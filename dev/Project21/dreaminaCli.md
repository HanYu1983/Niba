```
dreamina-canvas canvas create "test cli" --use
    canvas: test cli
    project_id: 7bde8355-46c1-47b0-97c3-f1018be319a6
    web_url: https://dreamina.capcut.com/ai-tool/ai-canvas/7bde8355-46c1-47b0-97c3-f1018be319a6
    current: true


dreamina-canvas model ls --type image


dreamina-canvas node create image --title "fox in snow" 
    action: create
    node_id: node_64qkv8vqtw
    saved_draft_version: 1

dreamina-canvas resource upload --project-id 7bde8355-46c1-47b0-97c3-f1018be319a6 --file .\test_story12\output\零點貨櫃_30shots\refs\char_enforcer\plate_00312_.png --name "char_enforcer"      
    resourceId: e1796b45-99c9-45f4-91b1-70118721d473
    sourceProjectId: 7bde8355-46c1-47b0-97c3-f1018be319a6
    mediaType: image


dreamina-canvas node create image --project-id 7bde8355-46c1-47b0-97c3-f1018be319a6 --title "from cli" --resource-id e1796b45-99c9-45f4-91b1-70118721d473 --import-kind local_upload
    action: create
    node_id: node_4sw4vs14h2
    saved_draft_version: 3

dreamina-canvas resource upload --project-id 7bde8355-46c1-47b0-97c3-f1018be319a6 --file .\test_story12\output\零點貨櫃_30shots\refs\audio_boss\t2v_1798130127722_00001_.wav --name "audio_boss"          
    resourceId: fc0b03d7-139c-4fdc-bb66-b938ec8da6ac
    sourceProjectId: 7bde8355-46c1-47b0-97c3-f1018be319a6
    mediaType: audio

dreamina-canvas node create audio --resource-id fc0b03d7-139c-4fdc-bb66-b938ec8da6ac --title "from cli voice" --import-kind local_upload
    action: create
    node_id: node_k45kdtpyj2
    saved_draft_version: 10

dreamina-canvas node create element --title "from cli element" --description "test elem" --main node_4sw4vs14h2

    action: create
    node_id: node_9k8dkncmhc
    saved_draft_version: 6

dreamina-canvas node edit element --node-id node_9k8dkncmhc --voice fc0b03d7-139c-4fdc-bb66-b938ec8da6ac
    action: edit
    node_id: node_9k8dkncmhc
    saved_draft_version: 7

dreamina-canvas node edit element --node-id node_9k8dkncmhc --voice node_k45kdtpyj2
    action: edit
    node_id: node_9k8dkncmhc
    saved_draft_version: 11

dreamina-canvas schema "node"
dreamina-canvas node --help
dreamina-canvas node edit --help
dreamina-canvas node edit audio --help
dreamina-canvas node create element --help
dreamina-canvas node create audio --help
dreamina-canvas voice ls --model legacy_tts 
```