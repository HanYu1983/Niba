import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createYoga } from 'graphql-yoga';
import { makeExecutableSchema } from '@graphql-tools/schema';
import { loadConfig } from './config.mjs';
import { createResolvers } from './graphql/resolvers.mjs';
import { typeDefs } from './graphql/schema.mjs';
import { scanProjectCatalog } from './scanner.mjs';
import { handleAssets, sendFile } from './staticServer.mjs';

const PUBLIC_FILES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'app.js'],
  ['/style.css', 'style.css'],
]);

const GRAPHIQL_QUERY = `# 小說轉視頻編輯器 API
query Projects {
  projects {
    key
    folderName
    fileName
    refCount
    shotCount
    isFavorite
  }
}

mutation SetProjectFavorite($projectKey: ID!, $favorite: Boolean!) {
  setProjectFavorite(projectKey: $projectKey, favorite: $favorite) {
    success projectKey isFavorite message
  }
}

query Project($key: ID!) {
  project(key: $key) {
    key
    data {
      references { id type prompt }
      shots { id prompt duration dialog ref_ids }
      metadata {
        updatedAt
        selectedRefs { targetId fileName url }
        selectedVideos { targetId fileName url }
        ignoredVideos
      }
    }
    assets {
      refs { refId files urls selectedFile selectedUrl }
      videos { shotId files urls selectedFile selectedUrl isIgnored }
    }
  }
}

# 讀取／覆蓋劇本原始 JSON
query ProjectRaw($key: ID!) {
  projectRawJson(key: $key) { key fileName byteSize updatedAt content }
}

mutation UpdateRawJson($projectKey: ID!, $content: String!) {
  updateRawJson(projectKey: $projectKey, content: $content) {
    success message byteSize refCount shotCount warnings
  }
}
`;

function jsonResponse(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function handleGraphQL(req, res, yoga) {
  const host = req.headers.host || 'localhost';
  const url = new URL(req.url || '/graphql', `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : value);
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const request = new Request(url, {
    method: req.method,
    headers,
    body: hasBody ? Readable.toWeb(req) : undefined,
    duplex: hasBody ? 'half' : undefined,
  });

  const response = await yoga.fetch(request);
  const responseHeaders = Object.fromEntries(response.headers.entries());
  res.writeHead(response.status, responseHeaders);

  if (!response.body || req.method === 'HEAD') {
    res.end();
    return;
  }

  for await (const chunk of Readable.fromWeb(response.body)) {
    res.write(chunk);
  }
  res.end();
}

async function handlePublic(req, res, config, pathname) {
  const fileName = PUBLIC_FILES.get(pathname);
  if (!fileName) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return;
  }
  await sendFile(req, res, path.join(config.publicDir, fileName), { cacheControl: 'no-cache' });
}

async function handleRequest(req, res, config, yoga) {
  const host = req.headers.host || 'localhost';
  let url;
  try {
    url = new URL(req.url || '/', `http://${host}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (url.pathname === '/graphql' || url.pathname === '/graphql/') {
    await handleGraphQL(req, res, yoga);
    return;
  }

  if (url.pathname === '/health') {
    jsonResponse(res, 200, {
      ok: true,
      rootDir: config.rootDir,
      useMock: config.useMock,
      outputDirName: config.outputDirName,
      staticPrefix: config.staticPrefix,
      graphqlEndpoint: '/graphql',
    });
    return;
  }

  if (url.pathname === config.staticPrefix || url.pathname.startsWith(`${config.staticPrefix}/`)) {
    await handleAssets(req, res, config);
    return;
  }

  await handlePublic(req, res, config, url.pathname);
}

/**
 * 建立並啟動 HTTP + GraphQL + 靜態資源服務。
 * 回傳 { server, config, url, close } 方便測試或嵌入其他程式。
 */
export async function startServer(overrides = {}, { quiet = false } = {}) {
  const config = await loadConfig(overrides);
  const resolvers = createResolvers(config);
  const schema = makeExecutableSchema({ typeDefs, resolvers });

  const yoga = createYoga({
    schema,
    graphqlEndpoint: '/graphql',
    landingPage: false,
    graphiql: {
      title: '小說轉視頻編輯器',
      defaultQuery: GRAPHIQL_QUERY,
    },
    cors: false,
    logging: false,
    maskedErrors: false,
  });

  const server = http.createServer((req, res) => {
    handleRequest(req, res, config, yoga).catch((error) => {
      console.error(`[server] ${req.method} ${req.url} 失敗：${error?.stack || error}`);
      if (!res.headersSent) {
        jsonResponse(res, 500, { ok: false, error: error?.message || String(error) });
      } else {
        res.destroy();
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, resolve);
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : config.port;
  const displayHost = config.host === '0.0.0.0' || config.host === '::' ? '127.0.0.1' : config.host;
  const url = `http://${displayHost}:${actualPort}`;

  if (!quiet) {
    let projectCount = 0;
    try {
      const { projects } = await scanProjectCatalog(config);
      projectCount = projects.size;
    } catch (error) {
      console.warn(`[server] 專案掃描失敗：${error.message}`);
    }
    console.log('[server] 小說轉視頻編輯器已啟動');
    console.log(`[server]   編輯器：${url}/`);
    console.log(`[server]   GraphQL：${url}/graphql`);
    console.log(`[server]   rootDir：${config.rootDir}`);
    console.log(`[server]   模式：${config.useMock ? 'Mock 生成（useMock=true）' : '真實生成器'}，找到 ${projectCount} 個專案`);
  }

  return {
    server,
    config,
    url,
    close: () => new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    }),
  };
}

const isDirectRun = process.argv[1]
  && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  startServer().then((instance) => {
    let closing = false;
    const shutdown = async (signal) => {
      if (closing) return;
      closing = true;
      console.log(`\n[server] 收到 ${signal}，正在關閉…`);
      try {
        await instance.close();
        process.exit(0);
      } catch (error) {
        console.error(`[server] 關閉失敗：${error.message}`);
        process.exit(1);
      }
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  }).catch((error) => {
    console.error(`[server] 啟動失敗：${error.message}`);
    process.exitCode = 1;
  });
}
