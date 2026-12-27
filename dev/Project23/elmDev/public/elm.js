(function(scope){
'use strict';

function F(arity, fun, wrapper) {
  wrapper.a = arity;
  wrapper.f = fun;
  return wrapper;
}

function F2(fun) {
  return F(2, fun, function(a) { return function(b) { return fun(a,b); }; })
}
function F3(fun) {
  return F(3, fun, function(a) {
    return function(b) { return function(c) { return fun(a, b, c); }; };
  });
}
function F4(fun) {
  return F(4, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return fun(a, b, c, d); }; }; };
  });
}
function F5(fun) {
  return F(5, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return fun(a, b, c, d, e); }; }; }; };
  });
}
function F6(fun) {
  return F(6, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return fun(a, b, c, d, e, f); }; }; }; }; };
  });
}
function F7(fun) {
  return F(7, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return function(g) { return fun(a, b, c, d, e, f, g); }; }; }; }; }; };
  });
}
function F8(fun) {
  return F(8, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return function(g) { return function(h) {
    return fun(a, b, c, d, e, f, g, h); }; }; }; }; }; }; };
  });
}
function F9(fun) {
  return F(9, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return function(g) { return function(h) { return function(i) {
    return fun(a, b, c, d, e, f, g, h, i); }; }; }; }; }; }; }; };
  });
}

function A2(fun, a, b) {
  return fun.a === 2 ? fun.f(a, b) : fun(a)(b);
}
function A3(fun, a, b, c) {
  return fun.a === 3 ? fun.f(a, b, c) : fun(a)(b)(c);
}
function A4(fun, a, b, c, d) {
  return fun.a === 4 ? fun.f(a, b, c, d) : fun(a)(b)(c)(d);
}
function A5(fun, a, b, c, d, e) {
  return fun.a === 5 ? fun.f(a, b, c, d, e) : fun(a)(b)(c)(d)(e);
}
function A6(fun, a, b, c, d, e, f) {
  return fun.a === 6 ? fun.f(a, b, c, d, e, f) : fun(a)(b)(c)(d)(e)(f);
}
function A7(fun, a, b, c, d, e, f, g) {
  return fun.a === 7 ? fun.f(a, b, c, d, e, f, g) : fun(a)(b)(c)(d)(e)(f)(g);
}
function A8(fun, a, b, c, d, e, f, g, h) {
  return fun.a === 8 ? fun.f(a, b, c, d, e, f, g, h) : fun(a)(b)(c)(d)(e)(f)(g)(h);
}
function A9(fun, a, b, c, d, e, f, g, h, i) {
  return fun.a === 9 ? fun.f(a, b, c, d, e, f, g, h, i) : fun(a)(b)(c)(d)(e)(f)(g)(h)(i);
}




// EQUALITY

function _Utils_eq(x, y)
{
	for (
		var pair, stack = [], isEqual = _Utils_eqHelp(x, y, 0, stack);
		isEqual && (pair = stack.pop());
		isEqual = _Utils_eqHelp(pair.a, pair.b, 0, stack)
		)
	{}

	return isEqual;
}

function _Utils_eqHelp(x, y, depth, stack)
{
	if (x === y)
	{
		return true;
	}

	if (typeof x !== 'object' || x === null || y === null)
	{
		typeof x === 'function' && _Debug_crash(5);
		return false;
	}

	if (depth > 100)
	{
		stack.push(_Utils_Tuple2(x,y));
		return true;
	}

	/**_UNUSED/
	if (x.$ === 'Set_elm_builtin')
	{
		x = $elm$core$Set$toList(x);
		y = $elm$core$Set$toList(y);
	}
	if (x.$ === 'RBNode_elm_builtin' || x.$ === 'RBEmpty_elm_builtin')
	{
		x = $elm$core$Dict$toList(x);
		y = $elm$core$Dict$toList(y);
	}
	//*/

	/**/
	if (x.$ < 0)
	{
		x = $elm$core$Dict$toList(x);
		y = $elm$core$Dict$toList(y);
	}
	//*/

	for (var key in x)
	{
		if (!_Utils_eqHelp(x[key], y[key], depth + 1, stack))
		{
			return false;
		}
	}
	return true;
}

var _Utils_equal = F2(_Utils_eq);
var _Utils_notEqual = F2(function(a, b) { return !_Utils_eq(a,b); });



// COMPARISONS

// Code in Generate/JavaScript.hs, Basics.js, and List.js depends on
// the particular integer values assigned to LT, EQ, and GT.

function _Utils_cmp(x, y, ord)
{
	if (typeof x !== 'object')
	{
		return x === y ? /*EQ*/ 0 : x < y ? /*LT*/ -1 : /*GT*/ 1;
	}

	/**_UNUSED/
	if (x instanceof String)
	{
		var a = x.valueOf();
		var b = y.valueOf();
		return a === b ? 0 : a < b ? -1 : 1;
	}
	//*/

	/**/
	if (typeof x.$ === 'undefined')
	//*/
	/**_UNUSED/
	if (x.$[0] === '#')
	//*/
	{
		return (ord = _Utils_cmp(x.a, y.a))
			? ord
			: (ord = _Utils_cmp(x.b, y.b))
				? ord
				: _Utils_cmp(x.c, y.c);
	}

	// traverse conses until end of a list or a mismatch
	for (; x.b && y.b && !(ord = _Utils_cmp(x.a, y.a)); x = x.b, y = y.b) {} // WHILE_CONSES
	return ord || (x.b ? /*GT*/ 1 : y.b ? /*LT*/ -1 : /*EQ*/ 0);
}

var _Utils_lt = F2(function(a, b) { return _Utils_cmp(a, b) < 0; });
var _Utils_le = F2(function(a, b) { return _Utils_cmp(a, b) < 1; });
var _Utils_gt = F2(function(a, b) { return _Utils_cmp(a, b) > 0; });
var _Utils_ge = F2(function(a, b) { return _Utils_cmp(a, b) >= 0; });

var _Utils_compare = F2(function(x, y)
{
	var n = _Utils_cmp(x, y);
	return n < 0 ? $elm$core$Basics$LT : n ? $elm$core$Basics$GT : $elm$core$Basics$EQ;
});


// COMMON VALUES

var _Utils_Tuple0 = 0;
var _Utils_Tuple0_UNUSED = { $: '#0' };

function _Utils_Tuple2(a, b) { return { a: a, b: b }; }
function _Utils_Tuple2_UNUSED(a, b) { return { $: '#2', a: a, b: b }; }

function _Utils_Tuple3(a, b, c) { return { a: a, b: b, c: c }; }
function _Utils_Tuple3_UNUSED(a, b, c) { return { $: '#3', a: a, b: b, c: c }; }

function _Utils_chr(c) { return c; }
function _Utils_chr_UNUSED(c) { return new String(c); }


// RECORDS

function _Utils_update(oldRecord, updatedFields)
{
	var newRecord = {};

	for (var key in oldRecord)
	{
		newRecord[key] = oldRecord[key];
	}

	for (var key in updatedFields)
	{
		newRecord[key] = updatedFields[key];
	}

	return newRecord;
}


// APPEND

var _Utils_append = F2(_Utils_ap);

function _Utils_ap(xs, ys)
{
	// append Strings
	if (typeof xs === 'string')
	{
		return xs + ys;
	}

	// append Lists
	if (!xs.b)
	{
		return ys;
	}
	var root = _List_Cons(xs.a, ys);
	xs = xs.b
	for (var curr = root; xs.b; xs = xs.b) // WHILE_CONS
	{
		curr = curr.b = _List_Cons(xs.a, ys);
	}
	return root;
}



var _List_Nil = { $: 0 };
var _List_Nil_UNUSED = { $: '[]' };

function _List_Cons(hd, tl) { return { $: 1, a: hd, b: tl }; }
function _List_Cons_UNUSED(hd, tl) { return { $: '::', a: hd, b: tl }; }


var _List_cons = F2(_List_Cons);

function _List_fromArray(arr)
{
	var out = _List_Nil;
	for (var i = arr.length; i--; )
	{
		out = _List_Cons(arr[i], out);
	}
	return out;
}

function _List_toArray(xs)
{
	for (var out = []; xs.b; xs = xs.b) // WHILE_CONS
	{
		out.push(xs.a);
	}
	return out;
}

var _List_map2 = F3(function(f, xs, ys)
{
	for (var arr = []; xs.b && ys.b; xs = xs.b, ys = ys.b) // WHILE_CONSES
	{
		arr.push(A2(f, xs.a, ys.a));
	}
	return _List_fromArray(arr);
});

var _List_map3 = F4(function(f, xs, ys, zs)
{
	for (var arr = []; xs.b && ys.b && zs.b; xs = xs.b, ys = ys.b, zs = zs.b) // WHILE_CONSES
	{
		arr.push(A3(f, xs.a, ys.a, zs.a));
	}
	return _List_fromArray(arr);
});

var _List_map4 = F5(function(f, ws, xs, ys, zs)
{
	for (var arr = []; ws.b && xs.b && ys.b && zs.b; ws = ws.b, xs = xs.b, ys = ys.b, zs = zs.b) // WHILE_CONSES
	{
		arr.push(A4(f, ws.a, xs.a, ys.a, zs.a));
	}
	return _List_fromArray(arr);
});

var _List_map5 = F6(function(f, vs, ws, xs, ys, zs)
{
	for (var arr = []; vs.b && ws.b && xs.b && ys.b && zs.b; vs = vs.b, ws = ws.b, xs = xs.b, ys = ys.b, zs = zs.b) // WHILE_CONSES
	{
		arr.push(A5(f, vs.a, ws.a, xs.a, ys.a, zs.a));
	}
	return _List_fromArray(arr);
});

var _List_sortBy = F2(function(f, xs)
{
	return _List_fromArray(_List_toArray(xs).sort(function(a, b) {
		return _Utils_cmp(f(a), f(b));
	}));
});

var _List_sortWith = F2(function(f, xs)
{
	return _List_fromArray(_List_toArray(xs).sort(function(a, b) {
		var ord = A2(f, a, b);
		return ord === $elm$core$Basics$EQ ? 0 : ord === $elm$core$Basics$LT ? -1 : 1;
	}));
});



var _JsArray_empty = [];

function _JsArray_singleton(value)
{
    return [value];
}

function _JsArray_length(array)
{
    return array.length;
}

var _JsArray_initialize = F3(function(size, offset, func)
{
    var result = new Array(size);

    for (var i = 0; i < size; i++)
    {
        result[i] = func(offset + i);
    }

    return result;
});

var _JsArray_initializeFromList = F2(function (max, ls)
{
    var result = new Array(max);

    for (var i = 0; i < max && ls.b; i++)
    {
        result[i] = ls.a;
        ls = ls.b;
    }

    result.length = i;
    return _Utils_Tuple2(result, ls);
});

var _JsArray_unsafeGet = F2(function(index, array)
{
    return array[index];
});

var _JsArray_unsafeSet = F3(function(index, value, array)
{
    var length = array.length;
    var result = new Array(length);

    for (var i = 0; i < length; i++)
    {
        result[i] = array[i];
    }

    result[index] = value;
    return result;
});

var _JsArray_push = F2(function(value, array)
{
    var length = array.length;
    var result = new Array(length + 1);

    for (var i = 0; i < length; i++)
    {
        result[i] = array[i];
    }

    result[length] = value;
    return result;
});

var _JsArray_foldl = F3(function(func, acc, array)
{
    var length = array.length;

    for (var i = 0; i < length; i++)
    {
        acc = A2(func, array[i], acc);
    }

    return acc;
});

var _JsArray_foldr = F3(function(func, acc, array)
{
    for (var i = array.length - 1; i >= 0; i--)
    {
        acc = A2(func, array[i], acc);
    }

    return acc;
});

var _JsArray_map = F2(function(func, array)
{
    var length = array.length;
    var result = new Array(length);

    for (var i = 0; i < length; i++)
    {
        result[i] = func(array[i]);
    }

    return result;
});

var _JsArray_indexedMap = F3(function(func, offset, array)
{
    var length = array.length;
    var result = new Array(length);

    for (var i = 0; i < length; i++)
    {
        result[i] = A2(func, offset + i, array[i]);
    }

    return result;
});

var _JsArray_slice = F3(function(from, to, array)
{
    return array.slice(from, to);
});

var _JsArray_appendN = F3(function(n, dest, source)
{
    var destLen = dest.length;
    var itemsToCopy = n - destLen;

    if (itemsToCopy > source.length)
    {
        itemsToCopy = source.length;
    }

    var size = destLen + itemsToCopy;
    var result = new Array(size);

    for (var i = 0; i < destLen; i++)
    {
        result[i] = dest[i];
    }

    for (var i = 0; i < itemsToCopy; i++)
    {
        result[i + destLen] = source[i];
    }

    return result;
});



// LOG

var _Debug_log = F2(function(tag, value)
{
	return value;
});

var _Debug_log_UNUSED = F2(function(tag, value)
{
	console.log(tag + ': ' + _Debug_toString(value));
	return value;
});


// TODOS

function _Debug_todo(moduleName, region)
{
	return function(message) {
		_Debug_crash(8, moduleName, region, message);
	};
}

function _Debug_todoCase(moduleName, region, value)
{
	return function(message) {
		_Debug_crash(9, moduleName, region, value, message);
	};
}


// TO STRING

function _Debug_toString(value)
{
	return '<internals>';
}

function _Debug_toString_UNUSED(value)
{
	return _Debug_toAnsiString(false, value);
}

function _Debug_toAnsiString(ansi, value)
{
	if (typeof value === 'function')
	{
		return _Debug_internalColor(ansi, '<function>');
	}

	if (typeof value === 'boolean')
	{
		return _Debug_ctorColor(ansi, value ? 'True' : 'False');
	}

	if (typeof value === 'number')
	{
		return _Debug_numberColor(ansi, value + '');
	}

	if (value instanceof String)
	{
		return _Debug_charColor(ansi, "'" + _Debug_addSlashes(value, true) + "'");
	}

	if (typeof value === 'string')
	{
		return _Debug_stringColor(ansi, '"' + _Debug_addSlashes(value, false) + '"');
	}

	if (typeof value === 'object' && '$' in value)
	{
		var tag = value.$;

		if (typeof tag === 'number')
		{
			return _Debug_internalColor(ansi, '<internals>');
		}

		if (tag[0] === '#')
		{
			var output = [];
			for (var k in value)
			{
				if (k === '$') continue;
				output.push(_Debug_toAnsiString(ansi, value[k]));
			}
			return '(' + output.join(',') + ')';
		}

		if (tag === 'Set_elm_builtin')
		{
			return _Debug_ctorColor(ansi, 'Set')
				+ _Debug_fadeColor(ansi, '.fromList') + ' '
				+ _Debug_toAnsiString(ansi, $elm$core$Set$toList(value));
		}

		if (tag === 'RBNode_elm_builtin' || tag === 'RBEmpty_elm_builtin')
		{
			return _Debug_ctorColor(ansi, 'Dict')
				+ _Debug_fadeColor(ansi, '.fromList') + ' '
				+ _Debug_toAnsiString(ansi, $elm$core$Dict$toList(value));
		}

		if (tag === 'Array_elm_builtin')
		{
			return _Debug_ctorColor(ansi, 'Array')
				+ _Debug_fadeColor(ansi, '.fromList') + ' '
				+ _Debug_toAnsiString(ansi, $elm$core$Array$toList(value));
		}

		if (tag === '::' || tag === '[]')
		{
			var output = '[';

			value.b && (output += _Debug_toAnsiString(ansi, value.a), value = value.b)

			for (; value.b; value = value.b) // WHILE_CONS
			{
				output += ',' + _Debug_toAnsiString(ansi, value.a);
			}
			return output + ']';
		}

		var output = '';
		for (var i in value)
		{
			if (i === '$') continue;
			var str = _Debug_toAnsiString(ansi, value[i]);
			var c0 = str[0];
			var parenless = c0 === '{' || c0 === '(' || c0 === '[' || c0 === '<' || c0 === '"' || str.indexOf(' ') < 0;
			output += ' ' + (parenless ? str : '(' + str + ')');
		}
		return _Debug_ctorColor(ansi, tag) + output;
	}

	if (typeof DataView === 'function' && value instanceof DataView)
	{
		return _Debug_stringColor(ansi, '<' + value.byteLength + ' bytes>');
	}

	if (typeof File !== 'undefined' && value instanceof File)
	{
		return _Debug_internalColor(ansi, '<' + value.name + '>');
	}

	if (typeof value === 'object')
	{
		var output = [];
		for (var key in value)
		{
			var field = key[0] === '_' ? key.slice(1) : key;
			output.push(_Debug_fadeColor(ansi, field) + ' = ' + _Debug_toAnsiString(ansi, value[key]));
		}
		if (output.length === 0)
		{
			return '{}';
		}
		return '{ ' + output.join(', ') + ' }';
	}

	return _Debug_internalColor(ansi, '<internals>');
}

function _Debug_addSlashes(str, isChar)
{
	var s = str
		.replace(/\\/g, '\\\\')
		.replace(/\n/g, '\\n')
		.replace(/\t/g, '\\t')
		.replace(/\r/g, '\\r')
		.replace(/\v/g, '\\v')
		.replace(/\0/g, '\\0');

	if (isChar)
	{
		return s.replace(/\'/g, '\\\'');
	}
	else
	{
		return s.replace(/\"/g, '\\"');
	}
}

function _Debug_ctorColor(ansi, string)
{
	return ansi ? '\x1b[96m' + string + '\x1b[0m' : string;
}

function _Debug_numberColor(ansi, string)
{
	return ansi ? '\x1b[95m' + string + '\x1b[0m' : string;
}

function _Debug_stringColor(ansi, string)
{
	return ansi ? '\x1b[93m' + string + '\x1b[0m' : string;
}

function _Debug_charColor(ansi, string)
{
	return ansi ? '\x1b[92m' + string + '\x1b[0m' : string;
}

function _Debug_fadeColor(ansi, string)
{
	return ansi ? '\x1b[37m' + string + '\x1b[0m' : string;
}

function _Debug_internalColor(ansi, string)
{
	return ansi ? '\x1b[36m' + string + '\x1b[0m' : string;
}

function _Debug_toHexDigit(n)
{
	return String.fromCharCode(n < 10 ? 48 + n : 55 + n);
}


// CRASH


function _Debug_crash(identifier)
{
	throw new Error('https://github.com/elm/core/blob/1.0.0/hints/' + identifier + '.md');
}


function _Debug_crash_UNUSED(identifier, fact1, fact2, fact3, fact4)
{
	switch(identifier)
	{
		case 0:
			throw new Error('What node should I take over? In JavaScript I need something like:\n\n    Elm.Main.init({\n        node: document.getElementById("elm-node")\n    })\n\nYou need to do this with any Browser.sandbox or Browser.element program.');

		case 1:
			throw new Error('Browser.application programs cannot handle URLs like this:\n\n    ' + document.location.href + '\n\nWhat is the root? The root of your file system? Try looking at this program with `elm reactor` or some other server.');

		case 2:
			var jsonErrorString = fact1;
			throw new Error('Problem with the flags given to your Elm program on initialization.\n\n' + jsonErrorString);

		case 3:
			var portName = fact1;
			throw new Error('There can only be one port named `' + portName + '`, but your program has multiple.');

		case 4:
			var portName = fact1;
			var problem = fact2;
			throw new Error('Trying to send an unexpected type of value through port `' + portName + '`:\n' + problem);

		case 5:
			throw new Error('Trying to use `(==)` on functions.\nThere is no way to know if functions are "the same" in the Elm sense.\nRead more about this at https://package.elm-lang.org/packages/elm/core/latest/Basics#== which describes why it is this way and what the better version will look like.');

		case 6:
			var moduleName = fact1;
			throw new Error('Your page is loading multiple Elm scripts with a module named ' + moduleName + '. Maybe a duplicate script is getting loaded accidentally? If not, rename one of them so I know which is which!');

		case 8:
			var moduleName = fact1;
			var region = fact2;
			var message = fact3;
			throw new Error('TODO in module `' + moduleName + '` ' + _Debug_regionToString(region) + '\n\n' + message);

		case 9:
			var moduleName = fact1;
			var region = fact2;
			var value = fact3;
			var message = fact4;
			throw new Error(
				'TODO in module `' + moduleName + '` from the `case` expression '
				+ _Debug_regionToString(region) + '\n\nIt received the following value:\n\n    '
				+ _Debug_toString(value).replace('\n', '\n    ')
				+ '\n\nBut the branch that handles it says:\n\n    ' + message.replace('\n', '\n    ')
			);

		case 10:
			throw new Error('Bug in https://github.com/elm/virtual-dom/issues');

		case 11:
			throw new Error('Cannot perform mod 0. Division by zero error.');
	}
}

function _Debug_regionToString(region)
{
	if (region.a6.af === region.br.af)
	{
		return 'on line ' + region.a6.af;
	}
	return 'on lines ' + region.a6.af + ' through ' + region.br.af;
}



// MATH

var _Basics_add = F2(function(a, b) { return a + b; });
var _Basics_sub = F2(function(a, b) { return a - b; });
var _Basics_mul = F2(function(a, b) { return a * b; });
var _Basics_fdiv = F2(function(a, b) { return a / b; });
var _Basics_idiv = F2(function(a, b) { return (a / b) | 0; });
var _Basics_pow = F2(Math.pow);

var _Basics_remainderBy = F2(function(b, a) { return a % b; });

// https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/divmodnote-letter.pdf
var _Basics_modBy = F2(function(modulus, x)
{
	var answer = x % modulus;
	return modulus === 0
		? _Debug_crash(11)
		:
	((answer > 0 && modulus < 0) || (answer < 0 && modulus > 0))
		? answer + modulus
		: answer;
});


// TRIGONOMETRY

var _Basics_pi = Math.PI;
var _Basics_e = Math.E;
var _Basics_cos = Math.cos;
var _Basics_sin = Math.sin;
var _Basics_tan = Math.tan;
var _Basics_acos = Math.acos;
var _Basics_asin = Math.asin;
var _Basics_atan = Math.atan;
var _Basics_atan2 = F2(Math.atan2);


// MORE MATH

function _Basics_toFloat(x) { return x; }
function _Basics_truncate(n) { return n | 0; }
function _Basics_isInfinite(n) { return n === Infinity || n === -Infinity; }

var _Basics_ceiling = Math.ceil;
var _Basics_floor = Math.floor;
var _Basics_round = Math.round;
var _Basics_sqrt = Math.sqrt;
var _Basics_log = Math.log;
var _Basics_isNaN = isNaN;


// BOOLEANS

function _Basics_not(bool) { return !bool; }
var _Basics_and = F2(function(a, b) { return a && b; });
var _Basics_or  = F2(function(a, b) { return a || b; });
var _Basics_xor = F2(function(a, b) { return a !== b; });



var _String_cons = F2(function(chr, str)
{
	return chr + str;
});

function _String_uncons(string)
{
	var word = string.charCodeAt(0);
	return !isNaN(word)
		? $elm$core$Maybe$Just(
			0xD800 <= word && word <= 0xDBFF
				? _Utils_Tuple2(_Utils_chr(string[0] + string[1]), string.slice(2))
				: _Utils_Tuple2(_Utils_chr(string[0]), string.slice(1))
		)
		: $elm$core$Maybe$Nothing;
}

var _String_append = F2(function(a, b)
{
	return a + b;
});

function _String_length(str)
{
	return str.length;
}

var _String_map = F2(function(func, string)
{
	var len = string.length;
	var array = new Array(len);
	var i = 0;
	while (i < len)
	{
		var word = string.charCodeAt(i);
		if (0xD800 <= word && word <= 0xDBFF)
		{
			array[i] = func(_Utils_chr(string[i] + string[i+1]));
			i += 2;
			continue;
		}
		array[i] = func(_Utils_chr(string[i]));
		i++;
	}
	return array.join('');
});

var _String_filter = F2(function(isGood, str)
{
	var arr = [];
	var len = str.length;
	var i = 0;
	while (i < len)
	{
		var char = str[i];
		var word = str.charCodeAt(i);
		i++;
		if (0xD800 <= word && word <= 0xDBFF)
		{
			char += str[i];
			i++;
		}

		if (isGood(_Utils_chr(char)))
		{
			arr.push(char);
		}
	}
	return arr.join('');
});

function _String_reverse(str)
{
	var len = str.length;
	var arr = new Array(len);
	var i = 0;
	while (i < len)
	{
		var word = str.charCodeAt(i);
		if (0xD800 <= word && word <= 0xDBFF)
		{
			arr[len - i] = str[i + 1];
			i++;
			arr[len - i] = str[i - 1];
			i++;
		}
		else
		{
			arr[len - i] = str[i];
			i++;
		}
	}
	return arr.join('');
}

var _String_foldl = F3(function(func, state, string)
{
	var len = string.length;
	var i = 0;
	while (i < len)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		i++;
		if (0xD800 <= word && word <= 0xDBFF)
		{
			char += string[i];
			i++;
		}
		state = A2(func, _Utils_chr(char), state);
	}
	return state;
});

var _String_foldr = F3(function(func, state, string)
{
	var i = string.length;
	while (i--)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		if (0xDC00 <= word && word <= 0xDFFF)
		{
			i--;
			char = string[i] + char;
		}
		state = A2(func, _Utils_chr(char), state);
	}
	return state;
});

var _String_split = F2(function(sep, str)
{
	return str.split(sep);
});

var _String_join = F2(function(sep, strs)
{
	return strs.join(sep);
});

var _String_slice = F3(function(start, end, str) {
	return str.slice(start, end);
});

function _String_trim(str)
{
	return str.trim();
}

function _String_trimLeft(str)
{
	return str.replace(/^\s+/, '');
}

function _String_trimRight(str)
{
	return str.replace(/\s+$/, '');
}

function _String_words(str)
{
	return _List_fromArray(str.trim().split(/\s+/g));
}

function _String_lines(str)
{
	return _List_fromArray(str.split(/\r\n|\r|\n/g));
}

function _String_toUpper(str)
{
	return str.toUpperCase();
}

function _String_toLower(str)
{
	return str.toLowerCase();
}

var _String_any = F2(function(isGood, string)
{
	var i = string.length;
	while (i--)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		if (0xDC00 <= word && word <= 0xDFFF)
		{
			i--;
			char = string[i] + char;
		}
		if (isGood(_Utils_chr(char)))
		{
			return true;
		}
	}
	return false;
});

var _String_all = F2(function(isGood, string)
{
	var i = string.length;
	while (i--)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		if (0xDC00 <= word && word <= 0xDFFF)
		{
			i--;
			char = string[i] + char;
		}
		if (!isGood(_Utils_chr(char)))
		{
			return false;
		}
	}
	return true;
});

var _String_contains = F2(function(sub, str)
{
	return str.indexOf(sub) > -1;
});

var _String_startsWith = F2(function(sub, str)
{
	return str.indexOf(sub) === 0;
});

var _String_endsWith = F2(function(sub, str)
{
	return str.length >= sub.length &&
		str.lastIndexOf(sub) === str.length - sub.length;
});

var _String_indexes = F2(function(sub, str)
{
	var subLen = sub.length;

	if (subLen < 1)
	{
		return _List_Nil;
	}

	var i = 0;
	var is = [];

	while ((i = str.indexOf(sub, i)) > -1)
	{
		is.push(i);
		i = i + subLen;
	}

	return _List_fromArray(is);
});


// TO STRING

function _String_fromNumber(number)
{
	return number + '';
}


// INT CONVERSIONS

function _String_toInt(str)
{
	var total = 0;
	var code0 = str.charCodeAt(0);
	var start = code0 == 0x2B /* + */ || code0 == 0x2D /* - */ ? 1 : 0;

	for (var i = start; i < str.length; ++i)
	{
		var code = str.charCodeAt(i);
		if (code < 0x30 || 0x39 < code)
		{
			return $elm$core$Maybe$Nothing;
		}
		total = 10 * total + code - 0x30;
	}

	return i == start
		? $elm$core$Maybe$Nothing
		: $elm$core$Maybe$Just(code0 == 0x2D ? -total : total);
}


// FLOAT CONVERSIONS

function _String_toFloat(s)
{
	// check if it is a hex, octal, or binary number
	if (s.length === 0 || /[\sxbo]/.test(s))
	{
		return $elm$core$Maybe$Nothing;
	}
	var n = +s;
	// faster isNaN check
	return n === n ? $elm$core$Maybe$Just(n) : $elm$core$Maybe$Nothing;
}

function _String_fromList(chars)
{
	return _List_toArray(chars).join('');
}




function _Char_toCode(char)
{
	var code = char.charCodeAt(0);
	if (0xD800 <= code && code <= 0xDBFF)
	{
		return (code - 0xD800) * 0x400 + char.charCodeAt(1) - 0xDC00 + 0x10000
	}
	return code;
}

function _Char_fromCode(code)
{
	return _Utils_chr(
		(code < 0 || 0x10FFFF < code)
			? '\uFFFD'
			:
		(code <= 0xFFFF)
			? String.fromCharCode(code)
			:
		(code -= 0x10000,
			String.fromCharCode(Math.floor(code / 0x400) + 0xD800, code % 0x400 + 0xDC00)
		)
	);
}

function _Char_toUpper(char)
{
	return _Utils_chr(char.toUpperCase());
}

function _Char_toLower(char)
{
	return _Utils_chr(char.toLowerCase());
}

function _Char_toLocaleUpper(char)
{
	return _Utils_chr(char.toLocaleUpperCase());
}

function _Char_toLocaleLower(char)
{
	return _Utils_chr(char.toLocaleLowerCase());
}



/**_UNUSED/
function _Json_errorToString(error)
{
	return $elm$json$Json$Decode$errorToString(error);
}
//*/


// CORE DECODERS

function _Json_succeed(msg)
{
	return {
		$: 0,
		a: msg
	};
}

function _Json_fail(msg)
{
	return {
		$: 1,
		a: msg
	};
}

function _Json_decodePrim(decoder)
{
	return { $: 2, b: decoder };
}

var _Json_decodeInt = _Json_decodePrim(function(value) {
	return (typeof value !== 'number')
		? _Json_expecting('an INT', value)
		:
	(-2147483647 < value && value < 2147483647 && (value | 0) === value)
		? $elm$core$Result$Ok(value)
		:
	(isFinite(value) && !(value % 1))
		? $elm$core$Result$Ok(value)
		: _Json_expecting('an INT', value);
});

var _Json_decodeBool = _Json_decodePrim(function(value) {
	return (typeof value === 'boolean')
		? $elm$core$Result$Ok(value)
		: _Json_expecting('a BOOL', value);
});

var _Json_decodeFloat = _Json_decodePrim(function(value) {
	return (typeof value === 'number')
		? $elm$core$Result$Ok(value)
		: _Json_expecting('a FLOAT', value);
});

var _Json_decodeValue = _Json_decodePrim(function(value) {
	return $elm$core$Result$Ok(_Json_wrap(value));
});

var _Json_decodeString = _Json_decodePrim(function(value) {
	return (typeof value === 'string')
		? $elm$core$Result$Ok(value)
		: (value instanceof String)
			? $elm$core$Result$Ok(value + '')
			: _Json_expecting('a STRING', value);
});

function _Json_decodeList(decoder) { return { $: 3, b: decoder }; }
function _Json_decodeArray(decoder) { return { $: 4, b: decoder }; }

function _Json_decodeNull(value) { return { $: 5, c: value }; }

var _Json_decodeField = F2(function(field, decoder)
{
	return {
		$: 6,
		d: field,
		b: decoder
	};
});

var _Json_decodeIndex = F2(function(index, decoder)
{
	return {
		$: 7,
		e: index,
		b: decoder
	};
});

function _Json_decodeKeyValuePairs(decoder)
{
	return {
		$: 8,
		b: decoder
	};
}

function _Json_mapMany(f, decoders)
{
	return {
		$: 9,
		f: f,
		g: decoders
	};
}

var _Json_andThen = F2(function(callback, decoder)
{
	return {
		$: 10,
		b: decoder,
		h: callback
	};
});

function _Json_oneOf(decoders)
{
	return {
		$: 11,
		g: decoders
	};
}


// DECODING OBJECTS

var _Json_map1 = F2(function(f, d1)
{
	return _Json_mapMany(f, [d1]);
});

var _Json_map2 = F3(function(f, d1, d2)
{
	return _Json_mapMany(f, [d1, d2]);
});

var _Json_map3 = F4(function(f, d1, d2, d3)
{
	return _Json_mapMany(f, [d1, d2, d3]);
});

var _Json_map4 = F5(function(f, d1, d2, d3, d4)
{
	return _Json_mapMany(f, [d1, d2, d3, d4]);
});

var _Json_map5 = F6(function(f, d1, d2, d3, d4, d5)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5]);
});

var _Json_map6 = F7(function(f, d1, d2, d3, d4, d5, d6)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5, d6]);
});

var _Json_map7 = F8(function(f, d1, d2, d3, d4, d5, d6, d7)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5, d6, d7]);
});

var _Json_map8 = F9(function(f, d1, d2, d3, d4, d5, d6, d7, d8)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5, d6, d7, d8]);
});


// DECODE

var _Json_runOnString = F2(function(decoder, string)
{
	try
	{
		var value = JSON.parse(string);
		return _Json_runHelp(decoder, value);
	}
	catch (e)
	{
		return $elm$core$Result$Err(A2($elm$json$Json$Decode$Failure, 'This is not valid JSON! ' + e.message, _Json_wrap(string)));
	}
});

var _Json_run = F2(function(decoder, value)
{
	return _Json_runHelp(decoder, _Json_unwrap(value));
});

function _Json_runHelp(decoder, value)
{
	switch (decoder.$)
	{
		case 2:
			return decoder.b(value);

		case 5:
			return (value === null)
				? $elm$core$Result$Ok(decoder.c)
				: _Json_expecting('null', value);

		case 3:
			if (!_Json_isArray(value))
			{
				return _Json_expecting('a LIST', value);
			}
			return _Json_runArrayDecoder(decoder.b, value, _List_fromArray);

		case 4:
			if (!_Json_isArray(value))
			{
				return _Json_expecting('an ARRAY', value);
			}
			return _Json_runArrayDecoder(decoder.b, value, _Json_toElmArray);

		case 6:
			var field = decoder.d;
			if (typeof value !== 'object' || value === null || !(field in value))
			{
				return _Json_expecting('an OBJECT with a field named `' + field + '`', value);
			}
			var result = _Json_runHelp(decoder.b, value[field]);
			return ($elm$core$Result$isOk(result)) ? result : $elm$core$Result$Err(A2($elm$json$Json$Decode$Field, field, result.a));

		case 7:
			var index = decoder.e;
			if (!_Json_isArray(value))
			{
				return _Json_expecting('an ARRAY', value);
			}
			if (index >= value.length)
			{
				return _Json_expecting('a LONGER array. Need index ' + index + ' but only see ' + value.length + ' entries', value);
			}
			var result = _Json_runHelp(decoder.b, value[index]);
			return ($elm$core$Result$isOk(result)) ? result : $elm$core$Result$Err(A2($elm$json$Json$Decode$Index, index, result.a));

		case 8:
			if (typeof value !== 'object' || value === null || _Json_isArray(value))
			{
				return _Json_expecting('an OBJECT', value);
			}

			var keyValuePairs = _List_Nil;
			// TODO test perf of Object.keys and switch when support is good enough
			for (var key in value)
			{
				if (value.hasOwnProperty(key))
				{
					var result = _Json_runHelp(decoder.b, value[key]);
					if (!$elm$core$Result$isOk(result))
					{
						return $elm$core$Result$Err(A2($elm$json$Json$Decode$Field, key, result.a));
					}
					keyValuePairs = _List_Cons(_Utils_Tuple2(key, result.a), keyValuePairs);
				}
			}
			return $elm$core$Result$Ok($elm$core$List$reverse(keyValuePairs));

		case 9:
			var answer = decoder.f;
			var decoders = decoder.g;
			for (var i = 0; i < decoders.length; i++)
			{
				var result = _Json_runHelp(decoders[i], value);
				if (!$elm$core$Result$isOk(result))
				{
					return result;
				}
				answer = answer(result.a);
			}
			return $elm$core$Result$Ok(answer);

		case 10:
			var result = _Json_runHelp(decoder.b, value);
			return (!$elm$core$Result$isOk(result))
				? result
				: _Json_runHelp(decoder.h(result.a), value);

		case 11:
			var errors = _List_Nil;
			for (var temp = decoder.g; temp.b; temp = temp.b) // WHILE_CONS
			{
				var result = _Json_runHelp(temp.a, value);
				if ($elm$core$Result$isOk(result))
				{
					return result;
				}
				errors = _List_Cons(result.a, errors);
			}
			return $elm$core$Result$Err($elm$json$Json$Decode$OneOf($elm$core$List$reverse(errors)));

		case 1:
			return $elm$core$Result$Err(A2($elm$json$Json$Decode$Failure, decoder.a, _Json_wrap(value)));

		case 0:
			return $elm$core$Result$Ok(decoder.a);
	}
}

function _Json_runArrayDecoder(decoder, value, toElmValue)
{
	var len = value.length;
	var array = new Array(len);
	for (var i = 0; i < len; i++)
	{
		var result = _Json_runHelp(decoder, value[i]);
		if (!$elm$core$Result$isOk(result))
		{
			return $elm$core$Result$Err(A2($elm$json$Json$Decode$Index, i, result.a));
		}
		array[i] = result.a;
	}
	return $elm$core$Result$Ok(toElmValue(array));
}

function _Json_isArray(value)
{
	return Array.isArray(value) || (typeof FileList !== 'undefined' && value instanceof FileList);
}

function _Json_toElmArray(array)
{
	return A2($elm$core$Array$initialize, array.length, function(i) { return array[i]; });
}

function _Json_expecting(type, value)
{
	return $elm$core$Result$Err(A2($elm$json$Json$Decode$Failure, 'Expecting ' + type, _Json_wrap(value)));
}


// EQUALITY

function _Json_equality(x, y)
{
	if (x === y)
	{
		return true;
	}

	if (x.$ !== y.$)
	{
		return false;
	}

	switch (x.$)
	{
		case 0:
		case 1:
			return x.a === y.a;

		case 2:
			return x.b === y.b;

		case 5:
			return x.c === y.c;

		case 3:
		case 4:
		case 8:
			return _Json_equality(x.b, y.b);

		case 6:
			return x.d === y.d && _Json_equality(x.b, y.b);

		case 7:
			return x.e === y.e && _Json_equality(x.b, y.b);

		case 9:
			return x.f === y.f && _Json_listEquality(x.g, y.g);

		case 10:
			return x.h === y.h && _Json_equality(x.b, y.b);

		case 11:
			return _Json_listEquality(x.g, y.g);
	}
}

function _Json_listEquality(aDecoders, bDecoders)
{
	var len = aDecoders.length;
	if (len !== bDecoders.length)
	{
		return false;
	}
	for (var i = 0; i < len; i++)
	{
		if (!_Json_equality(aDecoders[i], bDecoders[i]))
		{
			return false;
		}
	}
	return true;
}


// ENCODE

var _Json_encode = F2(function(indentLevel, value)
{
	return JSON.stringify(_Json_unwrap(value), null, indentLevel) + '';
});

function _Json_wrap_UNUSED(value) { return { $: 0, a: value }; }
function _Json_unwrap_UNUSED(value) { return value.a; }

function _Json_wrap(value) { return value; }
function _Json_unwrap(value) { return value; }

function _Json_emptyArray() { return []; }
function _Json_emptyObject() { return {}; }

var _Json_addField = F3(function(key, value, object)
{
	object[key] = _Json_unwrap(value);
	return object;
});

function _Json_addEntry(func)
{
	return F2(function(entry, array)
	{
		array.push(_Json_unwrap(func(entry)));
		return array;
	});
}

var _Json_encodeNull = _Json_wrap(null);



// TASKS

function _Scheduler_succeed(value)
{
	return {
		$: 0,
		a: value
	};
}

function _Scheduler_fail(error)
{
	return {
		$: 1,
		a: error
	};
}

function _Scheduler_binding(callback)
{
	return {
		$: 2,
		b: callback,
		c: null
	};
}

var _Scheduler_andThen = F2(function(callback, task)
{
	return {
		$: 3,
		b: callback,
		d: task
	};
});

var _Scheduler_onError = F2(function(callback, task)
{
	return {
		$: 4,
		b: callback,
		d: task
	};
});

function _Scheduler_receive(callback)
{
	return {
		$: 5,
		b: callback
	};
}


// PROCESSES

var _Scheduler_guid = 0;

function _Scheduler_rawSpawn(task)
{
	var proc = {
		$: 0,
		e: _Scheduler_guid++,
		f: task,
		g: null,
		h: []
	};

	_Scheduler_enqueue(proc);

	return proc;
}

function _Scheduler_spawn(task)
{
	return _Scheduler_binding(function(callback) {
		callback(_Scheduler_succeed(_Scheduler_rawSpawn(task)));
	});
}

function _Scheduler_rawSend(proc, msg)
{
	proc.h.push(msg);
	_Scheduler_enqueue(proc);
}

var _Scheduler_send = F2(function(proc, msg)
{
	return _Scheduler_binding(function(callback) {
		_Scheduler_rawSend(proc, msg);
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
});

function _Scheduler_kill(proc)
{
	return _Scheduler_binding(function(callback) {
		var task = proc.f;
		if (task.$ === 2 && task.c)
		{
			task.c();
		}

		proc.f = null;

		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
}


/* STEP PROCESSES

type alias Process =
  { $ : tag
  , id : unique_id
  , root : Task
  , stack : null | { $: SUCCEED | FAIL, a: callback, b: stack }
  , mailbox : [msg]
  }

*/


var _Scheduler_working = false;
var _Scheduler_queue = [];


function _Scheduler_enqueue(proc)
{
	_Scheduler_queue.push(proc);
	if (_Scheduler_working)
	{
		return;
	}
	_Scheduler_working = true;
	while (proc = _Scheduler_queue.shift())
	{
		_Scheduler_step(proc);
	}
	_Scheduler_working = false;
}


function _Scheduler_step(proc)
{
	while (proc.f)
	{
		var rootTag = proc.f.$;
		if (rootTag === 0 || rootTag === 1)
		{
			while (proc.g && proc.g.$ !== rootTag)
			{
				proc.g = proc.g.i;
			}
			if (!proc.g)
			{
				return;
			}
			proc.f = proc.g.b(proc.f.a);
			proc.g = proc.g.i;
		}
		else if (rootTag === 2)
		{
			proc.f.c = proc.f.b(function(newRoot) {
				proc.f = newRoot;
				_Scheduler_enqueue(proc);
			});
			return;
		}
		else if (rootTag === 5)
		{
			if (proc.h.length === 0)
			{
				return;
			}
			proc.f = proc.f.b(proc.h.shift());
		}
		else // if (rootTag === 3 || rootTag === 4)
		{
			proc.g = {
				$: rootTag === 3 ? 0 : 1,
				b: proc.f.b,
				i: proc.g
			};
			proc.f = proc.f.d;
		}
	}
}



function _Process_sleep(time)
{
	return _Scheduler_binding(function(callback) {
		var id = setTimeout(function() {
			callback(_Scheduler_succeed(_Utils_Tuple0));
		}, time);

		return function() { clearTimeout(id); };
	});
}




// PROGRAMS


var _Platform_worker = F4(function(impl, flagDecoder, debugMetadata, args)
{
	return _Platform_initialize(
		flagDecoder,
		args,
		impl.cz,
		impl.cP,
		impl.cM,
		function() { return function() {} }
	);
});



// INITIALIZE A PROGRAM


function _Platform_initialize(flagDecoder, args, init, update, subscriptions, stepperBuilder)
{
	var result = A2(_Json_run, flagDecoder, _Json_wrap(args ? args['flags'] : undefined));
	$elm$core$Result$isOk(result) || _Debug_crash(2 /**_UNUSED/, _Json_errorToString(result.a) /**/);
	var managers = {};
	var initPair = init(result.a);
	var model = initPair.a;
	var stepper = stepperBuilder(sendToApp, model);
	var ports = _Platform_setupEffects(managers, sendToApp);

	function sendToApp(msg, viewMetadata)
	{
		var pair = A2(update, msg, model);
		stepper(model = pair.a, viewMetadata);
		_Platform_enqueueEffects(managers, pair.b, subscriptions(model));
	}

	_Platform_enqueueEffects(managers, initPair.b, subscriptions(model));

	return ports ? { ports: ports } : {};
}



// TRACK PRELOADS
//
// This is used by code in elm/browser and elm/http
// to register any HTTP requests that are triggered by init.
//


var _Platform_preload;


function _Platform_registerPreload(url)
{
	_Platform_preload.add(url);
}



// EFFECT MANAGERS


var _Platform_effectManagers = {};


function _Platform_setupEffects(managers, sendToApp)
{
	var ports;

	// setup all necessary effect managers
	for (var key in _Platform_effectManagers)
	{
		var manager = _Platform_effectManagers[key];

		if (manager.a)
		{
			ports = ports || {};
			ports[key] = manager.a(key, sendToApp);
		}

		managers[key] = _Platform_instantiateManager(manager, sendToApp);
	}

	return ports;
}


function _Platform_createManager(init, onEffects, onSelfMsg, cmdMap, subMap)
{
	return {
		b: init,
		c: onEffects,
		d: onSelfMsg,
		e: cmdMap,
		f: subMap
	};
}


function _Platform_instantiateManager(info, sendToApp)
{
	var router = {
		g: sendToApp,
		h: undefined
	};

	var onEffects = info.c;
	var onSelfMsg = info.d;
	var cmdMap = info.e;
	var subMap = info.f;

	function loop(state)
	{
		return A2(_Scheduler_andThen, loop, _Scheduler_receive(function(msg)
		{
			var value = msg.a;

			if (msg.$ === 0)
			{
				return A3(onSelfMsg, router, value, state);
			}

			return cmdMap && subMap
				? A4(onEffects, router, value.i, value.j, state)
				: A3(onEffects, router, cmdMap ? value.i : value.j, state);
		}));
	}

	return router.h = _Scheduler_rawSpawn(A2(_Scheduler_andThen, loop, info.b));
}



// ROUTING


var _Platform_sendToApp = F2(function(router, msg)
{
	return _Scheduler_binding(function(callback)
	{
		router.g(msg);
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
});


var _Platform_sendToSelf = F2(function(router, msg)
{
	return A2(_Scheduler_send, router.h, {
		$: 0,
		a: msg
	});
});



// BAGS


function _Platform_leaf(home)
{
	return function(value)
	{
		return {
			$: 1,
			k: home,
			l: value
		};
	};
}


function _Platform_batch(list)
{
	return {
		$: 2,
		m: list
	};
}


var _Platform_map = F2(function(tagger, bag)
{
	return {
		$: 3,
		n: tagger,
		o: bag
	}
});



// PIPE BAGS INTO EFFECT MANAGERS
//
// Effects must be queued!
//
// Say your init contains a synchronous command, like Time.now or Time.here
//
//   - This will produce a batch of effects (FX_1)
//   - The synchronous task triggers the subsequent `update` call
//   - This will produce a batch of effects (FX_2)
//
// If we just start dispatching FX_2, subscriptions from FX_2 can be processed
// before subscriptions from FX_1. No good! Earlier versions of this code had
// this problem, leading to these reports:
//
//   https://github.com/elm/core/issues/980
//   https://github.com/elm/core/pull/981
//   https://github.com/elm/compiler/issues/1776
//
// The queue is necessary to avoid ordering issues for synchronous commands.


// Why use true/false here? Why not just check the length of the queue?
// The goal is to detect "are we currently dispatching effects?" If we
// are, we need to bail and let the ongoing while loop handle things.
//
// Now say the queue has 1 element. When we dequeue the final element,
// the queue will be empty, but we are still actively dispatching effects.
// So you could get queue jumping in a really tricky category of cases.
//
var _Platform_effectsQueue = [];
var _Platform_effectsActive = false;


function _Platform_enqueueEffects(managers, cmdBag, subBag)
{
	_Platform_effectsQueue.push({ p: managers, q: cmdBag, r: subBag });

	if (_Platform_effectsActive) return;

	_Platform_effectsActive = true;
	for (var fx; fx = _Platform_effectsQueue.shift(); )
	{
		_Platform_dispatchEffects(fx.p, fx.q, fx.r);
	}
	_Platform_effectsActive = false;
}


function _Platform_dispatchEffects(managers, cmdBag, subBag)
{
	var effectsDict = {};
	_Platform_gatherEffects(true, cmdBag, effectsDict, null);
	_Platform_gatherEffects(false, subBag, effectsDict, null);

	for (var home in managers)
	{
		_Scheduler_rawSend(managers[home], {
			$: 'fx',
			a: effectsDict[home] || { i: _List_Nil, j: _List_Nil }
		});
	}
}


function _Platform_gatherEffects(isCmd, bag, effectsDict, taggers)
{
	switch (bag.$)
	{
		case 1:
			var home = bag.k;
			var effect = _Platform_toEffect(isCmd, home, taggers, bag.l);
			effectsDict[home] = _Platform_insert(isCmd, effect, effectsDict[home]);
			return;

		case 2:
			for (var list = bag.m; list.b; list = list.b) // WHILE_CONS
			{
				_Platform_gatherEffects(isCmd, list.a, effectsDict, taggers);
			}
			return;

		case 3:
			_Platform_gatherEffects(isCmd, bag.o, effectsDict, {
				s: bag.n,
				t: taggers
			});
			return;
	}
}


function _Platform_toEffect(isCmd, home, taggers, value)
{
	function applyTaggers(x)
	{
		for (var temp = taggers; temp; temp = temp.t)
		{
			x = temp.s(x);
		}
		return x;
	}

	var map = isCmd
		? _Platform_effectManagers[home].e
		: _Platform_effectManagers[home].f;

	return A2(map, applyTaggers, value)
}


function _Platform_insert(isCmd, newEffect, effects)
{
	effects = effects || { i: _List_Nil, j: _List_Nil };

	isCmd
		? (effects.i = _List_Cons(newEffect, effects.i))
		: (effects.j = _List_Cons(newEffect, effects.j));

	return effects;
}



// PORTS


function _Platform_checkPortName(name)
{
	if (_Platform_effectManagers[name])
	{
		_Debug_crash(3, name)
	}
}



// OUTGOING PORTS


function _Platform_outgoingPort(name, converter)
{
	_Platform_checkPortName(name);
	_Platform_effectManagers[name] = {
		e: _Platform_outgoingPortMap,
		u: converter,
		a: _Platform_setupOutgoingPort
	};
	return _Platform_leaf(name);
}


var _Platform_outgoingPortMap = F2(function(tagger, value) { return value; });


function _Platform_setupOutgoingPort(name)
{
	var subs = [];
	var converter = _Platform_effectManagers[name].u;

	// CREATE MANAGER

	var init = _Process_sleep(0);

	_Platform_effectManagers[name].b = init;
	_Platform_effectManagers[name].c = F3(function(router, cmdList, state)
	{
		for ( ; cmdList.b; cmdList = cmdList.b) // WHILE_CONS
		{
			// grab a separate reference to subs in case unsubscribe is called
			var currentSubs = subs;
			var value = _Json_unwrap(converter(cmdList.a));
			for (var i = 0; i < currentSubs.length; i++)
			{
				currentSubs[i](value);
			}
		}
		return init;
	});

	// PUBLIC API

	function subscribe(callback)
	{
		subs.push(callback);
	}

	function unsubscribe(callback)
	{
		// copy subs into a new array in case unsubscribe is called within a
		// subscribed callback
		subs = subs.slice();
		var index = subs.indexOf(callback);
		if (index >= 0)
		{
			subs.splice(index, 1);
		}
	}

	return {
		subscribe: subscribe,
		unsubscribe: unsubscribe
	};
}



// INCOMING PORTS


function _Platform_incomingPort(name, converter)
{
	_Platform_checkPortName(name);
	_Platform_effectManagers[name] = {
		f: _Platform_incomingPortMap,
		u: converter,
		a: _Platform_setupIncomingPort
	};
	return _Platform_leaf(name);
}


var _Platform_incomingPortMap = F2(function(tagger, finalTagger)
{
	return function(value)
	{
		return tagger(finalTagger(value));
	};
});


function _Platform_setupIncomingPort(name, sendToApp)
{
	var subs = _List_Nil;
	var converter = _Platform_effectManagers[name].u;

	// CREATE MANAGER

	var init = _Scheduler_succeed(null);

	_Platform_effectManagers[name].b = init;
	_Platform_effectManagers[name].c = F3(function(router, subList, state)
	{
		subs = subList;
		return init;
	});

	// PUBLIC API

	function send(incomingValue)
	{
		var result = A2(_Json_run, converter, _Json_wrap(incomingValue));

		$elm$core$Result$isOk(result) || _Debug_crash(4, name, result.a);

		var value = result.a;
		for (var temp = subs; temp.b; temp = temp.b) // WHILE_CONS
		{
			sendToApp(temp.a(value));
		}
	}

	return { send: send };
}



// EXPORT ELM MODULES
//
// Have DEBUG and PROD versions so that we can (1) give nicer errors in
// debug mode and (2) not pay for the bits needed for that in prod mode.
//


function _Platform_export(exports)
{
	scope['Elm']
		? _Platform_mergeExportsProd(scope['Elm'], exports)
		: scope['Elm'] = exports;
}


function _Platform_mergeExportsProd(obj, exports)
{
	for (var name in exports)
	{
		(name in obj)
			? (name == 'init')
				? _Debug_crash(6)
				: _Platform_mergeExportsProd(obj[name], exports[name])
			: (obj[name] = exports[name]);
	}
}


function _Platform_export_UNUSED(exports)
{
	scope['Elm']
		? _Platform_mergeExportsDebug('Elm', scope['Elm'], exports)
		: scope['Elm'] = exports;
}


function _Platform_mergeExportsDebug(moduleName, obj, exports)
{
	for (var name in exports)
	{
		(name in obj)
			? (name == 'init')
				? _Debug_crash(6, moduleName)
				: _Platform_mergeExportsDebug(moduleName + '.' + name, obj[name], exports[name])
			: (obj[name] = exports[name]);
	}
}




// HELPERS


var _VirtualDom_divertHrefToApp;

var _VirtualDom_doc = typeof document !== 'undefined' ? document : {};


function _VirtualDom_appendChild(parent, child)
{
	parent.appendChild(child);
}

var _VirtualDom_init = F4(function(virtualNode, flagDecoder, debugMetadata, args)
{
	// NOTE: this function needs _Platform_export available to work

	/**/
	var node = args['node'];
	//*/
	/**_UNUSED/
	var node = args && args['node'] ? args['node'] : _Debug_crash(0);
	//*/

	node.parentNode.replaceChild(
		_VirtualDom_render(virtualNode, function() {}),
		node
	);

	return {};
});



// TEXT


function _VirtualDom_text(string)
{
	return {
		$: 0,
		a: string
	};
}



// NODE


var _VirtualDom_nodeNS = F2(function(namespace, tag)
{
	return F2(function(factList, kidList)
	{
		for (var kids = [], descendantsCount = 0; kidList.b; kidList = kidList.b) // WHILE_CONS
		{
			var kid = kidList.a;
			descendantsCount += (kid.b || 0);
			kids.push(kid);
		}
		descendantsCount += kids.length;

		return {
			$: 1,
			c: tag,
			d: _VirtualDom_organizeFacts(factList),
			e: kids,
			f: namespace,
			b: descendantsCount
		};
	});
});


var _VirtualDom_node = _VirtualDom_nodeNS(undefined);



// KEYED NODE


var _VirtualDom_keyedNodeNS = F2(function(namespace, tag)
{
	return F2(function(factList, kidList)
	{
		for (var kids = [], descendantsCount = 0; kidList.b; kidList = kidList.b) // WHILE_CONS
		{
			var kid = kidList.a;
			descendantsCount += (kid.b.b || 0);
			kids.push(kid);
		}
		descendantsCount += kids.length;

		return {
			$: 2,
			c: tag,
			d: _VirtualDom_organizeFacts(factList),
			e: kids,
			f: namespace,
			b: descendantsCount
		};
	});
});


var _VirtualDom_keyedNode = _VirtualDom_keyedNodeNS(undefined);



// CUSTOM


function _VirtualDom_custom(factList, model, render, diff)
{
	return {
		$: 3,
		d: _VirtualDom_organizeFacts(factList),
		g: model,
		h: render,
		i: diff
	};
}



// MAP


var _VirtualDom_map = F2(function(tagger, node)
{
	return {
		$: 4,
		j: tagger,
		k: node,
		b: 1 + (node.b || 0)
	};
});



// LAZY


function _VirtualDom_thunk(refs, thunk)
{
	return {
		$: 5,
		l: refs,
		m: thunk,
		k: undefined
	};
}

var _VirtualDom_lazy = F2(function(func, a)
{
	return _VirtualDom_thunk([func, a], function() {
		return func(a);
	});
});

var _VirtualDom_lazy2 = F3(function(func, a, b)
{
	return _VirtualDom_thunk([func, a, b], function() {
		return A2(func, a, b);
	});
});

var _VirtualDom_lazy3 = F4(function(func, a, b, c)
{
	return _VirtualDom_thunk([func, a, b, c], function() {
		return A3(func, a, b, c);
	});
});

var _VirtualDom_lazy4 = F5(function(func, a, b, c, d)
{
	return _VirtualDom_thunk([func, a, b, c, d], function() {
		return A4(func, a, b, c, d);
	});
});

var _VirtualDom_lazy5 = F6(function(func, a, b, c, d, e)
{
	return _VirtualDom_thunk([func, a, b, c, d, e], function() {
		return A5(func, a, b, c, d, e);
	});
});

var _VirtualDom_lazy6 = F7(function(func, a, b, c, d, e, f)
{
	return _VirtualDom_thunk([func, a, b, c, d, e, f], function() {
		return A6(func, a, b, c, d, e, f);
	});
});

var _VirtualDom_lazy7 = F8(function(func, a, b, c, d, e, f, g)
{
	return _VirtualDom_thunk([func, a, b, c, d, e, f, g], function() {
		return A7(func, a, b, c, d, e, f, g);
	});
});

var _VirtualDom_lazy8 = F9(function(func, a, b, c, d, e, f, g, h)
{
	return _VirtualDom_thunk([func, a, b, c, d, e, f, g, h], function() {
		return A8(func, a, b, c, d, e, f, g, h);
	});
});



// FACTS


var _VirtualDom_on = F2(function(key, handler)
{
	return {
		$: 'a0',
		n: key,
		o: handler
	};
});
var _VirtualDom_style = F2(function(key, value)
{
	return {
		$: 'a1',
		n: key,
		o: value
	};
});
var _VirtualDom_property = F2(function(key, value)
{
	return {
		$: 'a2',
		n: key,
		o: value
	};
});
var _VirtualDom_attribute = F2(function(key, value)
{
	return {
		$: 'a3',
		n: key,
		o: value
	};
});
var _VirtualDom_attributeNS = F3(function(namespace, key, value)
{
	return {
		$: 'a4',
		n: key,
		o: { f: namespace, o: value }
	};
});



// XSS ATTACK VECTOR CHECKS
//
// For some reason, tabs can appear in href protocols and it still works.
// So '\tjava\tSCRIPT:alert("!!!")' and 'javascript:alert("!!!")' are the same
// in practice. That is why _VirtualDom_RE_js and _VirtualDom_RE_js_html look
// so freaky.
//
// Pulling the regular expressions out to the top level gives a slight speed
// boost in small benchmarks (4-10%) but hoisting values to reduce allocation
// can be unpredictable in large programs where JIT may have a harder time with
// functions are not fully self-contained. The benefit is more that the js and
// js_html ones are so weird that I prefer to see them near each other.


var _VirtualDom_RE_script = /^script$/i;
var _VirtualDom_RE_on_formAction = /^(on|formAction$)/i;
var _VirtualDom_RE_js = /^\s*j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:/i;
var _VirtualDom_RE_js_html = /^\s*(j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t\s*:|d\s*a\s*t\s*a\s*:\s*t\s*e\s*x\s*t\s*\/\s*h\s*t\s*m\s*l\s*(,|;))/i;


function _VirtualDom_noScript(tag)
{
	return _VirtualDom_RE_script.test(tag) ? 'p' : tag;
}

function _VirtualDom_noOnOrFormAction(key)
{
	return _VirtualDom_RE_on_formAction.test(key) ? 'data-' + key : key;
}

function _VirtualDom_noInnerHtmlOrFormAction(key)
{
	return key == 'innerHTML' || key == 'formAction' ? 'data-' + key : key;
}

function _VirtualDom_noJavaScriptUri(value)
{
	return _VirtualDom_RE_js.test(value)
		? /**/''//*//**_UNUSED/'javascript:alert("This is an XSS vector. Please use ports or web components instead.")'//*/
		: value;
}

function _VirtualDom_noJavaScriptOrHtmlUri(value)
{
	return _VirtualDom_RE_js_html.test(value)
		? /**/''//*//**_UNUSED/'javascript:alert("This is an XSS vector. Please use ports or web components instead.")'//*/
		: value;
}

function _VirtualDom_noJavaScriptOrHtmlJson(value)
{
	return (typeof _Json_unwrap(value) === 'string' && _VirtualDom_RE_js_html.test(_Json_unwrap(value)))
		? _Json_wrap(
			/**/''//*//**_UNUSED/'javascript:alert("This is an XSS vector. Please use ports or web components instead.")'//*/
		) : value;
}



// MAP FACTS


var _VirtualDom_mapAttribute = F2(function(func, attr)
{
	return (attr.$ === 'a0')
		? A2(_VirtualDom_on, attr.n, _VirtualDom_mapHandler(func, attr.o))
		: attr;
});

function _VirtualDom_mapHandler(func, handler)
{
	var tag = $elm$virtual_dom$VirtualDom$toHandlerInt(handler);

	// 0 = Normal
	// 1 = MayStopPropagation
	// 2 = MayPreventDefault
	// 3 = Custom

	return {
		$: handler.$,
		a:
			!tag
				? A2($elm$json$Json$Decode$map, func, handler.a)
				:
			A3($elm$json$Json$Decode$map2,
				tag < 3
					? _VirtualDom_mapEventTuple
					: _VirtualDom_mapEventRecord,
				$elm$json$Json$Decode$succeed(func),
				handler.a
			)
	};
}

var _VirtualDom_mapEventTuple = F2(function(func, tuple)
{
	return _Utils_Tuple2(func(tuple.a), tuple.b);
});

var _VirtualDom_mapEventRecord = F2(function(func, record)
{
	return {
		a: func(record.a),
		a8: record.a8,
		aZ: record.aZ
	}
});



// ORGANIZE FACTS


function _VirtualDom_organizeFacts(factList)
{
	for (var facts = {}; factList.b; factList = factList.b) // WHILE_CONS
	{
		var entry = factList.a;

		var tag = entry.$;
		var key = entry.n;
		var value = entry.o;

		if (tag === 'a2')
		{
			(key === 'className')
				? _VirtualDom_addClass(facts, key, _Json_unwrap(value))
				: facts[key] = _Json_unwrap(value);

			continue;
		}

		var subFacts = facts[tag] || (facts[tag] = {});
		(tag === 'a3' && key === 'class')
			? _VirtualDom_addClass(subFacts, key, value)
			: subFacts[key] = value;
	}

	return facts;
}

function _VirtualDom_addClass(object, key, newClass)
{
	var classes = object[key];
	object[key] = classes ? classes + ' ' + newClass : newClass;
}



// RENDER


function _VirtualDom_render(vNode, eventNode)
{
	var tag = vNode.$;

	if (tag === 5)
	{
		return _VirtualDom_render(vNode.k || (vNode.k = vNode.m()), eventNode);
	}

	if (tag === 0)
	{
		return _VirtualDom_doc.createTextNode(vNode.a);
	}

	if (tag === 4)
	{
		var subNode = vNode.k;
		var tagger = vNode.j;

		while (subNode.$ === 4)
		{
			typeof tagger !== 'object'
				? tagger = [tagger, subNode.j]
				: tagger.push(subNode.j);

			subNode = subNode.k;
		}

		var subEventRoot = { j: tagger, p: eventNode };
		var domNode = _VirtualDom_render(subNode, subEventRoot);
		domNode.elm_event_node_ref = subEventRoot;
		return domNode;
	}

	if (tag === 3)
	{
		var domNode = vNode.h(vNode.g);
		_VirtualDom_applyFacts(domNode, eventNode, vNode.d);
		return domNode;
	}

	// at this point `tag` must be 1 or 2

	var domNode = vNode.f
		? _VirtualDom_doc.createElementNS(vNode.f, vNode.c)
		: _VirtualDom_doc.createElement(vNode.c);

	if (_VirtualDom_divertHrefToApp && vNode.c == 'a')
	{
		domNode.addEventListener('click', _VirtualDom_divertHrefToApp(domNode));
	}

	_VirtualDom_applyFacts(domNode, eventNode, vNode.d);

	for (var kids = vNode.e, i = 0; i < kids.length; i++)
	{
		_VirtualDom_appendChild(domNode, _VirtualDom_render(tag === 1 ? kids[i] : kids[i].b, eventNode));
	}

	return domNode;
}



// APPLY FACTS


function _VirtualDom_applyFacts(domNode, eventNode, facts)
{
	for (var key in facts)
	{
		var value = facts[key];

		key === 'a1'
			? _VirtualDom_applyStyles(domNode, value)
			:
		key === 'a0'
			? _VirtualDom_applyEvents(domNode, eventNode, value)
			:
		key === 'a3'
			? _VirtualDom_applyAttrs(domNode, value)
			:
		key === 'a4'
			? _VirtualDom_applyAttrsNS(domNode, value)
			:
		((key !== 'value' && key !== 'checked') || domNode[key] !== value) && (domNode[key] = value);
	}
}



// APPLY STYLES


function _VirtualDom_applyStyles(domNode, styles)
{
	var domNodeStyle = domNode.style;

	for (var key in styles)
	{
		domNodeStyle[key] = styles[key];
	}
}



// APPLY ATTRS


function _VirtualDom_applyAttrs(domNode, attrs)
{
	for (var key in attrs)
	{
		var value = attrs[key];
		typeof value !== 'undefined'
			? domNode.setAttribute(key, value)
			: domNode.removeAttribute(key);
	}
}



// APPLY NAMESPACED ATTRS


function _VirtualDom_applyAttrsNS(domNode, nsAttrs)
{
	for (var key in nsAttrs)
	{
		var pair = nsAttrs[key];
		var namespace = pair.f;
		var value = pair.o;

		typeof value !== 'undefined'
			? domNode.setAttributeNS(namespace, key, value)
			: domNode.removeAttributeNS(namespace, key);
	}
}



// APPLY EVENTS


function _VirtualDom_applyEvents(domNode, eventNode, events)
{
	var allCallbacks = domNode.elmFs || (domNode.elmFs = {});

	for (var key in events)
	{
		var newHandler = events[key];
		var oldCallback = allCallbacks[key];

		if (!newHandler)
		{
			domNode.removeEventListener(key, oldCallback);
			allCallbacks[key] = undefined;
			continue;
		}

		if (oldCallback)
		{
			var oldHandler = oldCallback.q;
			if (oldHandler.$ === newHandler.$)
			{
				oldCallback.q = newHandler;
				continue;
			}
			domNode.removeEventListener(key, oldCallback);
		}

		oldCallback = _VirtualDom_makeCallback(eventNode, newHandler);
		domNode.addEventListener(key, oldCallback,
			_VirtualDom_passiveSupported
			&& { passive: $elm$virtual_dom$VirtualDom$toHandlerInt(newHandler) < 2 }
		);
		allCallbacks[key] = oldCallback;
	}
}



// PASSIVE EVENTS


var _VirtualDom_passiveSupported;

try
{
	window.addEventListener('t', null, Object.defineProperty({}, 'passive', {
		get: function() { _VirtualDom_passiveSupported = true; }
	}));
}
catch(e) {}



// EVENT HANDLERS


function _VirtualDom_makeCallback(eventNode, initialHandler)
{
	function callback(event)
	{
		var handler = callback.q;
		var result = _Json_runHelp(handler.a, event);

		if (!$elm$core$Result$isOk(result))
		{
			return;
		}

		var tag = $elm$virtual_dom$VirtualDom$toHandlerInt(handler);

		// 0 = Normal
		// 1 = MayStopPropagation
		// 2 = MayPreventDefault
		// 3 = Custom

		var value = result.a;
		var message = !tag ? value : tag < 3 ? value.a : value.a;
		var stopPropagation = tag == 1 ? value.b : tag == 3 && value.a8;
		var currentEventNode = (
			stopPropagation && event.stopPropagation(),
			(tag == 2 ? value.b : tag == 3 && value.aZ) && event.preventDefault(),
			eventNode
		);
		var tagger;
		var i;
		while (tagger = currentEventNode.j)
		{
			if (typeof tagger == 'function')
			{
				message = tagger(message);
			}
			else
			{
				for (var i = tagger.length; i--; )
				{
					message = tagger[i](message);
				}
			}
			currentEventNode = currentEventNode.p;
		}
		currentEventNode(message, stopPropagation); // stopPropagation implies isSync
	}

	callback.q = initialHandler;

	return callback;
}

function _VirtualDom_equalEvents(x, y)
{
	return x.$ == y.$ && _Json_equality(x.a, y.a);
}



// DIFF


// TODO: Should we do patches like in iOS?
//
// type Patch
//   = At Int Patch
//   | Batch (List Patch)
//   | Change ...
//
// How could it not be better?
//
function _VirtualDom_diff(x, y)
{
	var patches = [];
	_VirtualDom_diffHelp(x, y, patches, 0);
	return patches;
}


function _VirtualDom_pushPatch(patches, type, index, data)
{
	var patch = {
		$: type,
		r: index,
		s: data,
		t: undefined,
		u: undefined
	};
	patches.push(patch);
	return patch;
}


function _VirtualDom_diffHelp(x, y, patches, index)
{
	if (x === y)
	{
		return;
	}

	var xType = x.$;
	var yType = y.$;

	// Bail if you run into different types of nodes. Implies that the
	// structure has changed significantly and it's not worth a diff.
	if (xType !== yType)
	{
		if (xType === 1 && yType === 2)
		{
			y = _VirtualDom_dekey(y);
			yType = 1;
		}
		else
		{
			_VirtualDom_pushPatch(patches, 0, index, y);
			return;
		}
	}

	// Now we know that both nodes are the same $.
	switch (yType)
	{
		case 5:
			var xRefs = x.l;
			var yRefs = y.l;
			var i = xRefs.length;
			var same = i === yRefs.length;
			while (same && i--)
			{
				same = xRefs[i] === yRefs[i];
			}
			if (same)
			{
				y.k = x.k;
				return;
			}
			y.k = y.m();
			var subPatches = [];
			_VirtualDom_diffHelp(x.k, y.k, subPatches, 0);
			subPatches.length > 0 && _VirtualDom_pushPatch(patches, 1, index, subPatches);
			return;

		case 4:
			// gather nested taggers
			var xTaggers = x.j;
			var yTaggers = y.j;
			var nesting = false;

			var xSubNode = x.k;
			while (xSubNode.$ === 4)
			{
				nesting = true;

				typeof xTaggers !== 'object'
					? xTaggers = [xTaggers, xSubNode.j]
					: xTaggers.push(xSubNode.j);

				xSubNode = xSubNode.k;
			}

			var ySubNode = y.k;
			while (ySubNode.$ === 4)
			{
				nesting = true;

				typeof yTaggers !== 'object'
					? yTaggers = [yTaggers, ySubNode.j]
					: yTaggers.push(ySubNode.j);

				ySubNode = ySubNode.k;
			}

			// Just bail if different numbers of taggers. This implies the
			// structure of the virtual DOM has changed.
			if (nesting && xTaggers.length !== yTaggers.length)
			{
				_VirtualDom_pushPatch(patches, 0, index, y);
				return;
			}

			// check if taggers are "the same"
			if (nesting ? !_VirtualDom_pairwiseRefEqual(xTaggers, yTaggers) : xTaggers !== yTaggers)
			{
				_VirtualDom_pushPatch(patches, 2, index, yTaggers);
			}

			// diff everything below the taggers
			_VirtualDom_diffHelp(xSubNode, ySubNode, patches, index + 1);
			return;

		case 0:
			if (x.a !== y.a)
			{
				_VirtualDom_pushPatch(patches, 3, index, y.a);
			}
			return;

		case 1:
			_VirtualDom_diffNodes(x, y, patches, index, _VirtualDom_diffKids);
			return;

		case 2:
			_VirtualDom_diffNodes(x, y, patches, index, _VirtualDom_diffKeyedKids);
			return;

		case 3:
			if (x.h !== y.h)
			{
				_VirtualDom_pushPatch(patches, 0, index, y);
				return;
			}

			var factsDiff = _VirtualDom_diffFacts(x.d, y.d);
			factsDiff && _VirtualDom_pushPatch(patches, 4, index, factsDiff);

			var patch = y.i(x.g, y.g);
			patch && _VirtualDom_pushPatch(patches, 5, index, patch);

			return;
	}
}

// assumes the incoming arrays are the same length
function _VirtualDom_pairwiseRefEqual(as, bs)
{
	for (var i = 0; i < as.length; i++)
	{
		if (as[i] !== bs[i])
		{
			return false;
		}
	}

	return true;
}

function _VirtualDom_diffNodes(x, y, patches, index, diffKids)
{
	// Bail if obvious indicators have changed. Implies more serious
	// structural changes such that it's not worth it to diff.
	if (x.c !== y.c || x.f !== y.f)
	{
		_VirtualDom_pushPatch(patches, 0, index, y);
		return;
	}

	var factsDiff = _VirtualDom_diffFacts(x.d, y.d);
	factsDiff && _VirtualDom_pushPatch(patches, 4, index, factsDiff);

	diffKids(x, y, patches, index);
}



// DIFF FACTS


// TODO Instead of creating a new diff object, it's possible to just test if
// there *is* a diff. During the actual patch, do the diff again and make the
// modifications directly. This way, there's no new allocations. Worth it?
function _VirtualDom_diffFacts(x, y, category)
{
	var diff;

	// look for changes and removals
	for (var xKey in x)
	{
		if (xKey === 'a1' || xKey === 'a0' || xKey === 'a3' || xKey === 'a4')
		{
			var subDiff = _VirtualDom_diffFacts(x[xKey], y[xKey] || {}, xKey);
			if (subDiff)
			{
				diff = diff || {};
				diff[xKey] = subDiff;
			}
			continue;
		}

		// remove if not in the new facts
		if (!(xKey in y))
		{
			diff = diff || {};
			diff[xKey] =
				!category
					? (typeof x[xKey] === 'string' ? '' : null)
					:
				(category === 'a1')
					? ''
					:
				(category === 'a0' || category === 'a3')
					? undefined
					:
				{ f: x[xKey].f, o: undefined };

			continue;
		}

		var xValue = x[xKey];
		var yValue = y[xKey];

		// reference equal, so don't worry about it
		if (xValue === yValue && xKey !== 'value' && xKey !== 'checked'
			|| category === 'a0' && _VirtualDom_equalEvents(xValue, yValue))
		{
			continue;
		}

		diff = diff || {};
		diff[xKey] = yValue;
	}

	// add new stuff
	for (var yKey in y)
	{
		if (!(yKey in x))
		{
			diff = diff || {};
			diff[yKey] = y[yKey];
		}
	}

	return diff;
}



// DIFF KIDS


function _VirtualDom_diffKids(xParent, yParent, patches, index)
{
	var xKids = xParent.e;
	var yKids = yParent.e;

	var xLen = xKids.length;
	var yLen = yKids.length;

	// FIGURE OUT IF THERE ARE INSERTS OR REMOVALS

	if (xLen > yLen)
	{
		_VirtualDom_pushPatch(patches, 6, index, {
			v: yLen,
			i: xLen - yLen
		});
	}
	else if (xLen < yLen)
	{
		_VirtualDom_pushPatch(patches, 7, index, {
			v: xLen,
			e: yKids
		});
	}

	// PAIRWISE DIFF EVERYTHING ELSE

	for (var minLen = xLen < yLen ? xLen : yLen, i = 0; i < minLen; i++)
	{
		var xKid = xKids[i];
		_VirtualDom_diffHelp(xKid, yKids[i], patches, ++index);
		index += xKid.b || 0;
	}
}



// KEYED DIFF


function _VirtualDom_diffKeyedKids(xParent, yParent, patches, rootIndex)
{
	var localPatches = [];

	var changes = {}; // Dict String Entry
	var inserts = []; // Array { index : Int, entry : Entry }
	// type Entry = { tag : String, vnode : VNode, index : Int, data : _ }

	var xKids = xParent.e;
	var yKids = yParent.e;
	var xLen = xKids.length;
	var yLen = yKids.length;
	var xIndex = 0;
	var yIndex = 0;

	var index = rootIndex;

	while (xIndex < xLen && yIndex < yLen)
	{
		var x = xKids[xIndex];
		var y = yKids[yIndex];

		var xKey = x.a;
		var yKey = y.a;
		var xNode = x.b;
		var yNode = y.b;

		var newMatch = undefined;
		var oldMatch = undefined;

		// check if keys match

		if (xKey === yKey)
		{
			index++;
			_VirtualDom_diffHelp(xNode, yNode, localPatches, index);
			index += xNode.b || 0;

			xIndex++;
			yIndex++;
			continue;
		}

		// look ahead 1 to detect insertions and removals.

		var xNext = xKids[xIndex + 1];
		var yNext = yKids[yIndex + 1];

		if (xNext)
		{
			var xNextKey = xNext.a;
			var xNextNode = xNext.b;
			oldMatch = yKey === xNextKey;
		}

		if (yNext)
		{
			var yNextKey = yNext.a;
			var yNextNode = yNext.b;
			newMatch = xKey === yNextKey;
		}


		// swap x and y
		if (newMatch && oldMatch)
		{
			index++;
			_VirtualDom_diffHelp(xNode, yNextNode, localPatches, index);
			_VirtualDom_insertNode(changes, localPatches, xKey, yNode, yIndex, inserts);
			index += xNode.b || 0;

			index++;
			_VirtualDom_removeNode(changes, localPatches, xKey, xNextNode, index);
			index += xNextNode.b || 0;

			xIndex += 2;
			yIndex += 2;
			continue;
		}

		// insert y
		if (newMatch)
		{
			index++;
			_VirtualDom_insertNode(changes, localPatches, yKey, yNode, yIndex, inserts);
			_VirtualDom_diffHelp(xNode, yNextNode, localPatches, index);
			index += xNode.b || 0;

			xIndex += 1;
			yIndex += 2;
			continue;
		}

		// remove x
		if (oldMatch)
		{
			index++;
			_VirtualDom_removeNode(changes, localPatches, xKey, xNode, index);
			index += xNode.b || 0;

			index++;
			_VirtualDom_diffHelp(xNextNode, yNode, localPatches, index);
			index += xNextNode.b || 0;

			xIndex += 2;
			yIndex += 1;
			continue;
		}

		// remove x, insert y
		if (xNext && xNextKey === yNextKey)
		{
			index++;
			_VirtualDom_removeNode(changes, localPatches, xKey, xNode, index);
			_VirtualDom_insertNode(changes, localPatches, yKey, yNode, yIndex, inserts);
			index += xNode.b || 0;

			index++;
			_VirtualDom_diffHelp(xNextNode, yNextNode, localPatches, index);
			index += xNextNode.b || 0;

			xIndex += 2;
			yIndex += 2;
			continue;
		}

		break;
	}

	// eat up any remaining nodes with removeNode and insertNode

	while (xIndex < xLen)
	{
		index++;
		var x = xKids[xIndex];
		var xNode = x.b;
		_VirtualDom_removeNode(changes, localPatches, x.a, xNode, index);
		index += xNode.b || 0;
		xIndex++;
	}

	while (yIndex < yLen)
	{
		var endInserts = endInserts || [];
		var y = yKids[yIndex];
		_VirtualDom_insertNode(changes, localPatches, y.a, y.b, undefined, endInserts);
		yIndex++;
	}

	if (localPatches.length > 0 || inserts.length > 0 || endInserts)
	{
		_VirtualDom_pushPatch(patches, 8, rootIndex, {
			w: localPatches,
			x: inserts,
			y: endInserts
		});
	}
}



// CHANGES FROM KEYED DIFF


var _VirtualDom_POSTFIX = '_elmW6BL';


function _VirtualDom_insertNode(changes, localPatches, key, vnode, yIndex, inserts)
{
	var entry = changes[key];

	// never seen this key before
	if (!entry)
	{
		entry = {
			c: 0,
			z: vnode,
			r: yIndex,
			s: undefined
		};

		inserts.push({ r: yIndex, A: entry });
		changes[key] = entry;

		return;
	}

	// this key was removed earlier, a match!
	if (entry.c === 1)
	{
		inserts.push({ r: yIndex, A: entry });

		entry.c = 2;
		var subPatches = [];
		_VirtualDom_diffHelp(entry.z, vnode, subPatches, entry.r);
		entry.r = yIndex;
		entry.s.s = {
			w: subPatches,
			A: entry
		};

		return;
	}

	// this key has already been inserted or moved, a duplicate!
	_VirtualDom_insertNode(changes, localPatches, key + _VirtualDom_POSTFIX, vnode, yIndex, inserts);
}


function _VirtualDom_removeNode(changes, localPatches, key, vnode, index)
{
	var entry = changes[key];

	// never seen this key before
	if (!entry)
	{
		var patch = _VirtualDom_pushPatch(localPatches, 9, index, undefined);

		changes[key] = {
			c: 1,
			z: vnode,
			r: index,
			s: patch
		};

		return;
	}

	// this key was inserted earlier, a match!
	if (entry.c === 0)
	{
		entry.c = 2;
		var subPatches = [];
		_VirtualDom_diffHelp(vnode, entry.z, subPatches, index);

		_VirtualDom_pushPatch(localPatches, 9, index, {
			w: subPatches,
			A: entry
		});

		return;
	}

	// this key has already been removed or moved, a duplicate!
	_VirtualDom_removeNode(changes, localPatches, key + _VirtualDom_POSTFIX, vnode, index);
}



// ADD DOM NODES
//
// Each DOM node has an "index" assigned in order of traversal. It is important
// to minimize our crawl over the actual DOM, so these indexes (along with the
// descendantsCount of virtual nodes) let us skip touching entire subtrees of
// the DOM if we know there are no patches there.


function _VirtualDom_addDomNodes(domNode, vNode, patches, eventNode)
{
	_VirtualDom_addDomNodesHelp(domNode, vNode, patches, 0, 0, vNode.b, eventNode);
}


// assumes `patches` is non-empty and indexes increase monotonically.
function _VirtualDom_addDomNodesHelp(domNode, vNode, patches, i, low, high, eventNode)
{
	var patch = patches[i];
	var index = patch.r;

	while (index === low)
	{
		var patchType = patch.$;

		if (patchType === 1)
		{
			_VirtualDom_addDomNodes(domNode, vNode.k, patch.s, eventNode);
		}
		else if (patchType === 8)
		{
			patch.t = domNode;
			patch.u = eventNode;

			var subPatches = patch.s.w;
			if (subPatches.length > 0)
			{
				_VirtualDom_addDomNodesHelp(domNode, vNode, subPatches, 0, low, high, eventNode);
			}
		}
		else if (patchType === 9)
		{
			patch.t = domNode;
			patch.u = eventNode;

			var data = patch.s;
			if (data)
			{
				data.A.s = domNode;
				var subPatches = data.w;
				if (subPatches.length > 0)
				{
					_VirtualDom_addDomNodesHelp(domNode, vNode, subPatches, 0, low, high, eventNode);
				}
			}
		}
		else
		{
			patch.t = domNode;
			patch.u = eventNode;
		}

		i++;

		if (!(patch = patches[i]) || (index = patch.r) > high)
		{
			return i;
		}
	}

	var tag = vNode.$;

	if (tag === 4)
	{
		var subNode = vNode.k;

		while (subNode.$ === 4)
		{
			subNode = subNode.k;
		}

		return _VirtualDom_addDomNodesHelp(domNode, subNode, patches, i, low + 1, high, domNode.elm_event_node_ref);
	}

	// tag must be 1 or 2 at this point

	var vKids = vNode.e;
	var childNodes = domNode.childNodes;
	for (var j = 0; j < vKids.length; j++)
	{
		low++;
		var vKid = tag === 1 ? vKids[j] : vKids[j].b;
		var nextLow = low + (vKid.b || 0);
		if (low <= index && index <= nextLow)
		{
			i = _VirtualDom_addDomNodesHelp(childNodes[j], vKid, patches, i, low, nextLow, eventNode);
			if (!(patch = patches[i]) || (index = patch.r) > high)
			{
				return i;
			}
		}
		low = nextLow;
	}
	return i;
}



// APPLY PATCHES


function _VirtualDom_applyPatches(rootDomNode, oldVirtualNode, patches, eventNode)
{
	if (patches.length === 0)
	{
		return rootDomNode;
	}

	_VirtualDom_addDomNodes(rootDomNode, oldVirtualNode, patches, eventNode);
	return _VirtualDom_applyPatchesHelp(rootDomNode, patches);
}

function _VirtualDom_applyPatchesHelp(rootDomNode, patches)
{
	for (var i = 0; i < patches.length; i++)
	{
		var patch = patches[i];
		var localDomNode = patch.t
		var newNode = _VirtualDom_applyPatch(localDomNode, patch);
		if (localDomNode === rootDomNode)
		{
			rootDomNode = newNode;
		}
	}
	return rootDomNode;
}

function _VirtualDom_applyPatch(domNode, patch)
{
	switch (patch.$)
	{
		case 0:
			return _VirtualDom_applyPatchRedraw(domNode, patch.s, patch.u);

		case 4:
			_VirtualDom_applyFacts(domNode, patch.u, patch.s);
			return domNode;

		case 3:
			domNode.replaceData(0, domNode.length, patch.s);
			return domNode;

		case 1:
			return _VirtualDom_applyPatchesHelp(domNode, patch.s);

		case 2:
			if (domNode.elm_event_node_ref)
			{
				domNode.elm_event_node_ref.j = patch.s;
			}
			else
			{
				domNode.elm_event_node_ref = { j: patch.s, p: patch.u };
			}
			return domNode;

		case 6:
			var data = patch.s;
			for (var i = 0; i < data.i; i++)
			{
				domNode.removeChild(domNode.childNodes[data.v]);
			}
			return domNode;

		case 7:
			var data = patch.s;
			var kids = data.e;
			var i = data.v;
			var theEnd = domNode.childNodes[i];
			for (; i < kids.length; i++)
			{
				domNode.insertBefore(_VirtualDom_render(kids[i], patch.u), theEnd);
			}
			return domNode;

		case 9:
			var data = patch.s;
			if (!data)
			{
				domNode.parentNode.removeChild(domNode);
				return domNode;
			}
			var entry = data.A;
			if (typeof entry.r !== 'undefined')
			{
				domNode.parentNode.removeChild(domNode);
			}
			entry.s = _VirtualDom_applyPatchesHelp(domNode, data.w);
			return domNode;

		case 8:
			return _VirtualDom_applyPatchReorder(domNode, patch);

		case 5:
			return patch.s(domNode);

		default:
			_Debug_crash(10); // 'Ran into an unknown patch!'
	}
}


function _VirtualDom_applyPatchRedraw(domNode, vNode, eventNode)
{
	var parentNode = domNode.parentNode;
	var newNode = _VirtualDom_render(vNode, eventNode);

	if (!newNode.elm_event_node_ref)
	{
		newNode.elm_event_node_ref = domNode.elm_event_node_ref;
	}

	if (parentNode && newNode !== domNode)
	{
		parentNode.replaceChild(newNode, domNode);
	}
	return newNode;
}


function _VirtualDom_applyPatchReorder(domNode, patch)
{
	var data = patch.s;

	// remove end inserts
	var frag = _VirtualDom_applyPatchReorderEndInsertsHelp(data.y, patch);

	// removals
	domNode = _VirtualDom_applyPatchesHelp(domNode, data.w);

	// inserts
	var inserts = data.x;
	for (var i = 0; i < inserts.length; i++)
	{
		var insert = inserts[i];
		var entry = insert.A;
		var node = entry.c === 2
			? entry.s
			: _VirtualDom_render(entry.z, patch.u);
		domNode.insertBefore(node, domNode.childNodes[insert.r]);
	}

	// add end inserts
	if (frag)
	{
		_VirtualDom_appendChild(domNode, frag);
	}

	return domNode;
}


function _VirtualDom_applyPatchReorderEndInsertsHelp(endInserts, patch)
{
	if (!endInserts)
	{
		return;
	}

	var frag = _VirtualDom_doc.createDocumentFragment();
	for (var i = 0; i < endInserts.length; i++)
	{
		var insert = endInserts[i];
		var entry = insert.A;
		_VirtualDom_appendChild(frag, entry.c === 2
			? entry.s
			: _VirtualDom_render(entry.z, patch.u)
		);
	}
	return frag;
}


function _VirtualDom_virtualize(node)
{
	// TEXT NODES

	if (node.nodeType === 3)
	{
		return _VirtualDom_text(node.textContent);
	}


	// WEIRD NODES

	if (node.nodeType !== 1)
	{
		return _VirtualDom_text('');
	}


	// ELEMENT NODES

	var attrList = _List_Nil;
	var attrs = node.attributes;
	for (var i = attrs.length; i--; )
	{
		var attr = attrs[i];
		var name = attr.name;
		var value = attr.value;
		attrList = _List_Cons( A2(_VirtualDom_attribute, name, value), attrList );
	}

	var tag = node.tagName.toLowerCase();
	var kidList = _List_Nil;
	var kids = node.childNodes;

	for (var i = kids.length; i--; )
	{
		kidList = _List_Cons(_VirtualDom_virtualize(kids[i]), kidList);
	}
	return A3(_VirtualDom_node, tag, attrList, kidList);
}

function _VirtualDom_dekey(keyedNode)
{
	var keyedKids = keyedNode.e;
	var len = keyedKids.length;
	var kids = new Array(len);
	for (var i = 0; i < len; i++)
	{
		kids[i] = keyedKids[i].b;
	}

	return {
		$: 1,
		c: keyedNode.c,
		d: keyedNode.d,
		e: kids,
		f: keyedNode.f,
		b: keyedNode.b
	};
}




// ELEMENT


var _Debugger_element;

var _Browser_element = _Debugger_element || F4(function(impl, flagDecoder, debugMetadata, args)
{
	return _Platform_initialize(
		flagDecoder,
		args,
		impl.cz,
		impl.cP,
		impl.cM,
		function(sendToApp, initialModel) {
			var view = impl.cQ;
			/**/
			var domNode = args['node'];
			//*/
			/**_UNUSED/
			var domNode = args && args['node'] ? args['node'] : _Debug_crash(0);
			//*/
			var currNode = _VirtualDom_virtualize(domNode);

			return _Browser_makeAnimator(initialModel, function(model)
			{
				var nextNode = view(model);
				var patches = _VirtualDom_diff(currNode, nextNode);
				domNode = _VirtualDom_applyPatches(domNode, currNode, patches, sendToApp);
				currNode = nextNode;
			});
		}
	);
});



// DOCUMENT


var _Debugger_document;

var _Browser_document = _Debugger_document || F4(function(impl, flagDecoder, debugMetadata, args)
{
	return _Platform_initialize(
		flagDecoder,
		args,
		impl.cz,
		impl.cP,
		impl.cM,
		function(sendToApp, initialModel) {
			var divertHrefToApp = impl.a2 && impl.a2(sendToApp)
			var view = impl.cQ;
			var title = _VirtualDom_doc.title;
			var bodyNode = _VirtualDom_doc.body;
			var currNode = _VirtualDom_virtualize(bodyNode);
			return _Browser_makeAnimator(initialModel, function(model)
			{
				_VirtualDom_divertHrefToApp = divertHrefToApp;
				var doc = view(model);
				var nextNode = _VirtualDom_node('body')(_List_Nil)(doc.ci);
				var patches = _VirtualDom_diff(currNode, nextNode);
				bodyNode = _VirtualDom_applyPatches(bodyNode, currNode, patches, sendToApp);
				currNode = nextNode;
				_VirtualDom_divertHrefToApp = 0;
				(title !== doc.z) && (_VirtualDom_doc.title = title = doc.z);
			});
		}
	);
});



// ANIMATION


var _Browser_cancelAnimationFrame =
	typeof cancelAnimationFrame !== 'undefined'
		? cancelAnimationFrame
		: function(id) { clearTimeout(id); };

var _Browser_requestAnimationFrame =
	typeof requestAnimationFrame !== 'undefined'
		? requestAnimationFrame
		: function(callback) { return setTimeout(callback, 1000 / 60); };


function _Browser_makeAnimator(model, draw)
{
	draw(model);

	var state = 0;

	function updateIfNeeded()
	{
		state = state === 1
			? 0
			: ( _Browser_requestAnimationFrame(updateIfNeeded), draw(model), 1 );
	}

	return function(nextModel, isSync)
	{
		model = nextModel;

		isSync
			? ( draw(model),
				state === 2 && (state = 1)
				)
			: ( state === 0 && _Browser_requestAnimationFrame(updateIfNeeded),
				state = 2
				);
	};
}



// APPLICATION


function _Browser_application(impl)
{
	var onUrlChange = impl.cC;
	var onUrlRequest = impl.cD;
	var key = function() { key.a(onUrlChange(_Browser_getUrl())); };

	return _Browser_document({
		a2: function(sendToApp)
		{
			key.a = sendToApp;
			_Browser_window.addEventListener('popstate', key);
			_Browser_window.navigator.userAgent.indexOf('Trident') < 0 || _Browser_window.addEventListener('hashchange', key);

			return F2(function(domNode, event)
			{
				if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button < 1 && !domNode.target && !domNode.hasAttribute('download'))
				{
					event.preventDefault();
					var href = domNode.href;
					var curr = _Browser_getUrl();
					var next = $elm$url$Url$fromString(href).a;
					sendToApp(onUrlRequest(
						(next
							&& curr.bT === next.bT
							&& curr.bz === next.bz
							&& curr.bM.a === next.bM.a
						)
							? $elm$browser$Browser$Internal(next)
							: $elm$browser$Browser$External(href)
					));
				}
			});
		},
		cz: function(flags)
		{
			return A3(impl.cz, flags, _Browser_getUrl(), key);
		},
		cQ: impl.cQ,
		cP: impl.cP,
		cM: impl.cM
	});
}

function _Browser_getUrl()
{
	return $elm$url$Url$fromString(_VirtualDom_doc.location.href).a || _Debug_crash(1);
}

var _Browser_go = F2(function(key, n)
{
	return A2($elm$core$Task$perform, $elm$core$Basics$never, _Scheduler_binding(function() {
		n && history.go(n);
		key();
	}));
});

var _Browser_pushUrl = F2(function(key, url)
{
	return A2($elm$core$Task$perform, $elm$core$Basics$never, _Scheduler_binding(function() {
		history.pushState({}, '', url);
		key();
	}));
});

var _Browser_replaceUrl = F2(function(key, url)
{
	return A2($elm$core$Task$perform, $elm$core$Basics$never, _Scheduler_binding(function() {
		history.replaceState({}, '', url);
		key();
	}));
});



// GLOBAL EVENTS


var _Browser_fakeNode = { addEventListener: function() {}, removeEventListener: function() {} };
var _Browser_doc = typeof document !== 'undefined' ? document : _Browser_fakeNode;
var _Browser_window = typeof window !== 'undefined' ? window : _Browser_fakeNode;

var _Browser_on = F3(function(node, eventName, sendToSelf)
{
	return _Scheduler_spawn(_Scheduler_binding(function(callback)
	{
		function handler(event)	{ _Scheduler_rawSpawn(sendToSelf(event)); }
		node.addEventListener(eventName, handler, _VirtualDom_passiveSupported && { passive: true });
		return function() { node.removeEventListener(eventName, handler); };
	}));
});

var _Browser_decodeEvent = F2(function(decoder, event)
{
	var result = _Json_runHelp(decoder, event);
	return $elm$core$Result$isOk(result) ? $elm$core$Maybe$Just(result.a) : $elm$core$Maybe$Nothing;
});



// PAGE VISIBILITY


function _Browser_visibilityInfo()
{
	return (typeof _VirtualDom_doc.hidden !== 'undefined')
		? { cu: 'hidden', cj: 'visibilitychange' }
		:
	(typeof _VirtualDom_doc.mozHidden !== 'undefined')
		? { cu: 'mozHidden', cj: 'mozvisibilitychange' }
		:
	(typeof _VirtualDom_doc.msHidden !== 'undefined')
		? { cu: 'msHidden', cj: 'msvisibilitychange' }
		:
	(typeof _VirtualDom_doc.webkitHidden !== 'undefined')
		? { cu: 'webkitHidden', cj: 'webkitvisibilitychange' }
		: { cu: 'hidden', cj: 'visibilitychange' };
}



// ANIMATION FRAMES


function _Browser_rAF()
{
	return _Scheduler_binding(function(callback)
	{
		var id = _Browser_requestAnimationFrame(function() {
			callback(_Scheduler_succeed(Date.now()));
		});

		return function() {
			_Browser_cancelAnimationFrame(id);
		};
	});
}


function _Browser_now()
{
	return _Scheduler_binding(function(callback)
	{
		callback(_Scheduler_succeed(Date.now()));
	});
}



// DOM STUFF


function _Browser_withNode(id, doStuff)
{
	return _Scheduler_binding(function(callback)
	{
		_Browser_requestAnimationFrame(function() {
			var node = document.getElementById(id);
			callback(node
				? _Scheduler_succeed(doStuff(node))
				: _Scheduler_fail($elm$browser$Browser$Dom$NotFound(id))
			);
		});
	});
}


function _Browser_withWindow(doStuff)
{
	return _Scheduler_binding(function(callback)
	{
		_Browser_requestAnimationFrame(function() {
			callback(_Scheduler_succeed(doStuff()));
		});
	});
}


// FOCUS and BLUR


var _Browser_call = F2(function(functionName, id)
{
	return _Browser_withNode(id, function(node) {
		node[functionName]();
		return _Utils_Tuple0;
	});
});



// WINDOW VIEWPORT


function _Browser_getViewport()
{
	return {
		bZ: _Browser_getScene(),
		b9: {
			cc: _Browser_window.pageXOffset,
			cd: _Browser_window.pageYOffset,
			cb: _Browser_doc.documentElement.clientWidth,
			by: _Browser_doc.documentElement.clientHeight
		}
	};
}

function _Browser_getScene()
{
	var body = _Browser_doc.body;
	var elem = _Browser_doc.documentElement;
	return {
		cb: Math.max(body.scrollWidth, body.offsetWidth, elem.scrollWidth, elem.offsetWidth, elem.clientWidth),
		by: Math.max(body.scrollHeight, body.offsetHeight, elem.scrollHeight, elem.offsetHeight, elem.clientHeight)
	};
}

var _Browser_setViewport = F2(function(x, y)
{
	return _Browser_withWindow(function()
	{
		_Browser_window.scroll(x, y);
		return _Utils_Tuple0;
	});
});



// ELEMENT VIEWPORT


function _Browser_getViewportOf(id)
{
	return _Browser_withNode(id, function(node)
	{
		return {
			bZ: {
				cb: node.scrollWidth,
				by: node.scrollHeight
			},
			b9: {
				cc: node.scrollLeft,
				cd: node.scrollTop,
				cb: node.clientWidth,
				by: node.clientHeight
			}
		};
	});
}


var _Browser_setViewportOf = F3(function(id, x, y)
{
	return _Browser_withNode(id, function(node)
	{
		node.scrollLeft = x;
		node.scrollTop = y;
		return _Utils_Tuple0;
	});
});



// ELEMENT


function _Browser_getElement(id)
{
	return _Browser_withNode(id, function(node)
	{
		var rect = node.getBoundingClientRect();
		var x = _Browser_window.pageXOffset;
		var y = _Browser_window.pageYOffset;
		return {
			bZ: _Browser_getScene(),
			b9: {
				cc: x,
				cd: y,
				cb: _Browser_doc.documentElement.clientWidth,
				by: _Browser_doc.documentElement.clientHeight
			},
			cn: {
				cc: x + rect.left,
				cd: y + rect.top,
				cb: rect.width,
				by: rect.height
			}
		};
	});
}



// LOAD and RELOAD


function _Browser_reload(skipCache)
{
	return A2($elm$core$Task$perform, $elm$core$Basics$never, _Scheduler_binding(function(callback)
	{
		_VirtualDom_doc.location.reload(skipCache);
	}));
}

function _Browser_load(url)
{
	return A2($elm$core$Task$perform, $elm$core$Basics$never, _Scheduler_binding(function(callback)
	{
		try
		{
			_Browser_window.location = url;
		}
		catch(err)
		{
			// Only Firefox can throw a NS_ERROR_MALFORMED_URI exception here.
			// Other browsers reload the page, so let's be consistent about that.
			_VirtualDom_doc.location.reload(false);
		}
	}));
}
var $author$project$Main$LinkClicked = function (a) {
	return {$: 0, a: a};
};
var $author$project$Main$UrlChanged = function (a) {
	return {$: 1, a: a};
};
var $elm$core$Basics$EQ = 1;
var $elm$core$Basics$GT = 2;
var $elm$core$Basics$LT = 0;
var $elm$core$List$cons = _List_cons;
var $elm$core$Dict$foldr = F3(
	function (func, acc, t) {
		foldr:
		while (true) {
			if (t.$ === -2) {
				return acc;
			} else {
				var key = t.b;
				var value = t.c;
				var left = t.d;
				var right = t.e;
				var $temp$func = func,
					$temp$acc = A3(
					func,
					key,
					value,
					A3($elm$core$Dict$foldr, func, acc, right)),
					$temp$t = left;
				func = $temp$func;
				acc = $temp$acc;
				t = $temp$t;
				continue foldr;
			}
		}
	});
var $elm$core$Dict$toList = function (dict) {
	return A3(
		$elm$core$Dict$foldr,
		F3(
			function (key, value, list) {
				return A2(
					$elm$core$List$cons,
					_Utils_Tuple2(key, value),
					list);
			}),
		_List_Nil,
		dict);
};
var $elm$core$Dict$keys = function (dict) {
	return A3(
		$elm$core$Dict$foldr,
		F3(
			function (key, value, keyList) {
				return A2($elm$core$List$cons, key, keyList);
			}),
		_List_Nil,
		dict);
};
var $elm$core$Set$toList = function (_v0) {
	var dict = _v0;
	return $elm$core$Dict$keys(dict);
};
var $elm$core$Elm$JsArray$foldr = _JsArray_foldr;
var $elm$core$Array$foldr = F3(
	function (func, baseCase, _v0) {
		var tree = _v0.c;
		var tail = _v0.d;
		var helper = F2(
			function (node, acc) {
				if (!node.$) {
					var subTree = node.a;
					return A3($elm$core$Elm$JsArray$foldr, helper, acc, subTree);
				} else {
					var values = node.a;
					return A3($elm$core$Elm$JsArray$foldr, func, acc, values);
				}
			});
		return A3(
			$elm$core$Elm$JsArray$foldr,
			helper,
			A3($elm$core$Elm$JsArray$foldr, func, baseCase, tail),
			tree);
	});
var $elm$core$Array$toList = function (array) {
	return A3($elm$core$Array$foldr, $elm$core$List$cons, _List_Nil, array);
};
var $elm$core$Result$Err = function (a) {
	return {$: 1, a: a};
};
var $elm$json$Json$Decode$Failure = F2(
	function (a, b) {
		return {$: 3, a: a, b: b};
	});
var $elm$json$Json$Decode$Field = F2(
	function (a, b) {
		return {$: 0, a: a, b: b};
	});
var $elm$json$Json$Decode$Index = F2(
	function (a, b) {
		return {$: 1, a: a, b: b};
	});
var $elm$core$Result$Ok = function (a) {
	return {$: 0, a: a};
};
var $elm$json$Json$Decode$OneOf = function (a) {
	return {$: 2, a: a};
};
var $elm$core$Basics$False = 1;
var $elm$core$Basics$add = _Basics_add;
var $elm$core$Maybe$Just = function (a) {
	return {$: 0, a: a};
};
var $elm$core$Maybe$Nothing = {$: 1};
var $elm$core$String$all = _String_all;
var $elm$core$Basics$and = _Basics_and;
var $elm$core$Basics$append = _Utils_append;
var $elm$json$Json$Encode$encode = _Json_encode;
var $elm$core$String$fromInt = _String_fromNumber;
var $elm$core$String$join = F2(
	function (sep, chunks) {
		return A2(
			_String_join,
			sep,
			_List_toArray(chunks));
	});
var $elm$core$String$split = F2(
	function (sep, string) {
		return _List_fromArray(
			A2(_String_split, sep, string));
	});
var $elm$json$Json$Decode$indent = function (str) {
	return A2(
		$elm$core$String$join,
		'\n    ',
		A2($elm$core$String$split, '\n', str));
};
var $elm$core$List$foldl = F3(
	function (func, acc, list) {
		foldl:
		while (true) {
			if (!list.b) {
				return acc;
			} else {
				var x = list.a;
				var xs = list.b;
				var $temp$func = func,
					$temp$acc = A2(func, x, acc),
					$temp$list = xs;
				func = $temp$func;
				acc = $temp$acc;
				list = $temp$list;
				continue foldl;
			}
		}
	});
var $elm$core$List$length = function (xs) {
	return A3(
		$elm$core$List$foldl,
		F2(
			function (_v0, i) {
				return i + 1;
			}),
		0,
		xs);
};
var $elm$core$List$map2 = _List_map2;
var $elm$core$Basics$le = _Utils_le;
var $elm$core$Basics$sub = _Basics_sub;
var $elm$core$List$rangeHelp = F3(
	function (lo, hi, list) {
		rangeHelp:
		while (true) {
			if (_Utils_cmp(lo, hi) < 1) {
				var $temp$lo = lo,
					$temp$hi = hi - 1,
					$temp$list = A2($elm$core$List$cons, hi, list);
				lo = $temp$lo;
				hi = $temp$hi;
				list = $temp$list;
				continue rangeHelp;
			} else {
				return list;
			}
		}
	});
var $elm$core$List$range = F2(
	function (lo, hi) {
		return A3($elm$core$List$rangeHelp, lo, hi, _List_Nil);
	});
var $elm$core$List$indexedMap = F2(
	function (f, xs) {
		return A3(
			$elm$core$List$map2,
			f,
			A2(
				$elm$core$List$range,
				0,
				$elm$core$List$length(xs) - 1),
			xs);
	});
var $elm$core$Char$toCode = _Char_toCode;
var $elm$core$Char$isLower = function (_char) {
	var code = $elm$core$Char$toCode(_char);
	return (97 <= code) && (code <= 122);
};
var $elm$core$Char$isUpper = function (_char) {
	var code = $elm$core$Char$toCode(_char);
	return (code <= 90) && (65 <= code);
};
var $elm$core$Basics$or = _Basics_or;
var $elm$core$Char$isAlpha = function (_char) {
	return $elm$core$Char$isLower(_char) || $elm$core$Char$isUpper(_char);
};
var $elm$core$Char$isDigit = function (_char) {
	var code = $elm$core$Char$toCode(_char);
	return (code <= 57) && (48 <= code);
};
var $elm$core$Char$isAlphaNum = function (_char) {
	return $elm$core$Char$isLower(_char) || ($elm$core$Char$isUpper(_char) || $elm$core$Char$isDigit(_char));
};
var $elm$core$List$reverse = function (list) {
	return A3($elm$core$List$foldl, $elm$core$List$cons, _List_Nil, list);
};
var $elm$core$String$uncons = _String_uncons;
var $elm$json$Json$Decode$errorOneOf = F2(
	function (i, error) {
		return '\n\n(' + ($elm$core$String$fromInt(i + 1) + (') ' + $elm$json$Json$Decode$indent(
			$elm$json$Json$Decode$errorToString(error))));
	});
var $elm$json$Json$Decode$errorToString = function (error) {
	return A2($elm$json$Json$Decode$errorToStringHelp, error, _List_Nil);
};
var $elm$json$Json$Decode$errorToStringHelp = F2(
	function (error, context) {
		errorToStringHelp:
		while (true) {
			switch (error.$) {
				case 0:
					var f = error.a;
					var err = error.b;
					var isSimple = function () {
						var _v1 = $elm$core$String$uncons(f);
						if (_v1.$ === 1) {
							return false;
						} else {
							var _v2 = _v1.a;
							var _char = _v2.a;
							var rest = _v2.b;
							return $elm$core$Char$isAlpha(_char) && A2($elm$core$String$all, $elm$core$Char$isAlphaNum, rest);
						}
					}();
					var fieldName = isSimple ? ('.' + f) : ('[\'' + (f + '\']'));
					var $temp$error = err,
						$temp$context = A2($elm$core$List$cons, fieldName, context);
					error = $temp$error;
					context = $temp$context;
					continue errorToStringHelp;
				case 1:
					var i = error.a;
					var err = error.b;
					var indexName = '[' + ($elm$core$String$fromInt(i) + ']');
					var $temp$error = err,
						$temp$context = A2($elm$core$List$cons, indexName, context);
					error = $temp$error;
					context = $temp$context;
					continue errorToStringHelp;
				case 2:
					var errors = error.a;
					if (!errors.b) {
						return 'Ran into a Json.Decode.oneOf with no possibilities' + function () {
							if (!context.b) {
								return '!';
							} else {
								return ' at json' + A2(
									$elm$core$String$join,
									'',
									$elm$core$List$reverse(context));
							}
						}();
					} else {
						if (!errors.b.b) {
							var err = errors.a;
							var $temp$error = err,
								$temp$context = context;
							error = $temp$error;
							context = $temp$context;
							continue errorToStringHelp;
						} else {
							var starter = function () {
								if (!context.b) {
									return 'Json.Decode.oneOf';
								} else {
									return 'The Json.Decode.oneOf at json' + A2(
										$elm$core$String$join,
										'',
										$elm$core$List$reverse(context));
								}
							}();
							var introduction = starter + (' failed in the following ' + ($elm$core$String$fromInt(
								$elm$core$List$length(errors)) + ' ways:'));
							return A2(
								$elm$core$String$join,
								'\n\n',
								A2(
									$elm$core$List$cons,
									introduction,
									A2($elm$core$List$indexedMap, $elm$json$Json$Decode$errorOneOf, errors)));
						}
					}
				default:
					var msg = error.a;
					var json = error.b;
					var introduction = function () {
						if (!context.b) {
							return 'Problem with the given value:\n\n';
						} else {
							return 'Problem with the value at json' + (A2(
								$elm$core$String$join,
								'',
								$elm$core$List$reverse(context)) + ':\n\n    ');
						}
					}();
					return introduction + ($elm$json$Json$Decode$indent(
						A2($elm$json$Json$Encode$encode, 4, json)) + ('\n\n' + msg));
			}
		}
	});
var $elm$core$Array$branchFactor = 32;
var $elm$core$Array$Array_elm_builtin = F4(
	function (a, b, c, d) {
		return {$: 0, a: a, b: b, c: c, d: d};
	});
var $elm$core$Elm$JsArray$empty = _JsArray_empty;
var $elm$core$Basics$ceiling = _Basics_ceiling;
var $elm$core$Basics$fdiv = _Basics_fdiv;
var $elm$core$Basics$logBase = F2(
	function (base, number) {
		return _Basics_log(number) / _Basics_log(base);
	});
var $elm$core$Basics$toFloat = _Basics_toFloat;
var $elm$core$Array$shiftStep = $elm$core$Basics$ceiling(
	A2($elm$core$Basics$logBase, 2, $elm$core$Array$branchFactor));
var $elm$core$Array$empty = A4($elm$core$Array$Array_elm_builtin, 0, $elm$core$Array$shiftStep, $elm$core$Elm$JsArray$empty, $elm$core$Elm$JsArray$empty);
var $elm$core$Elm$JsArray$initialize = _JsArray_initialize;
var $elm$core$Array$Leaf = function (a) {
	return {$: 1, a: a};
};
var $elm$core$Basics$apL = F2(
	function (f, x) {
		return f(x);
	});
var $elm$core$Basics$apR = F2(
	function (x, f) {
		return f(x);
	});
var $elm$core$Basics$eq = _Utils_equal;
var $elm$core$Basics$floor = _Basics_floor;
var $elm$core$Elm$JsArray$length = _JsArray_length;
var $elm$core$Basics$gt = _Utils_gt;
var $elm$core$Basics$max = F2(
	function (x, y) {
		return (_Utils_cmp(x, y) > 0) ? x : y;
	});
var $elm$core$Basics$mul = _Basics_mul;
var $elm$core$Array$SubTree = function (a) {
	return {$: 0, a: a};
};
var $elm$core$Elm$JsArray$initializeFromList = _JsArray_initializeFromList;
var $elm$core$Array$compressNodes = F2(
	function (nodes, acc) {
		compressNodes:
		while (true) {
			var _v0 = A2($elm$core$Elm$JsArray$initializeFromList, $elm$core$Array$branchFactor, nodes);
			var node = _v0.a;
			var remainingNodes = _v0.b;
			var newAcc = A2(
				$elm$core$List$cons,
				$elm$core$Array$SubTree(node),
				acc);
			if (!remainingNodes.b) {
				return $elm$core$List$reverse(newAcc);
			} else {
				var $temp$nodes = remainingNodes,
					$temp$acc = newAcc;
				nodes = $temp$nodes;
				acc = $temp$acc;
				continue compressNodes;
			}
		}
	});
var $elm$core$Tuple$first = function (_v0) {
	var x = _v0.a;
	return x;
};
var $elm$core$Array$treeFromBuilder = F2(
	function (nodeList, nodeListSize) {
		treeFromBuilder:
		while (true) {
			var newNodeSize = $elm$core$Basics$ceiling(nodeListSize / $elm$core$Array$branchFactor);
			if (newNodeSize === 1) {
				return A2($elm$core$Elm$JsArray$initializeFromList, $elm$core$Array$branchFactor, nodeList).a;
			} else {
				var $temp$nodeList = A2($elm$core$Array$compressNodes, nodeList, _List_Nil),
					$temp$nodeListSize = newNodeSize;
				nodeList = $temp$nodeList;
				nodeListSize = $temp$nodeListSize;
				continue treeFromBuilder;
			}
		}
	});
var $elm$core$Array$builderToArray = F2(
	function (reverseNodeList, builder) {
		if (!builder.f) {
			return A4(
				$elm$core$Array$Array_elm_builtin,
				$elm$core$Elm$JsArray$length(builder.g),
				$elm$core$Array$shiftStep,
				$elm$core$Elm$JsArray$empty,
				builder.g);
		} else {
			var treeLen = builder.f * $elm$core$Array$branchFactor;
			var depth = $elm$core$Basics$floor(
				A2($elm$core$Basics$logBase, $elm$core$Array$branchFactor, treeLen - 1));
			var correctNodeList = reverseNodeList ? $elm$core$List$reverse(builder.h) : builder.h;
			var tree = A2($elm$core$Array$treeFromBuilder, correctNodeList, builder.f);
			return A4(
				$elm$core$Array$Array_elm_builtin,
				$elm$core$Elm$JsArray$length(builder.g) + treeLen,
				A2($elm$core$Basics$max, 5, depth * $elm$core$Array$shiftStep),
				tree,
				builder.g);
		}
	});
var $elm$core$Basics$idiv = _Basics_idiv;
var $elm$core$Basics$lt = _Utils_lt;
var $elm$core$Array$initializeHelp = F5(
	function (fn, fromIndex, len, nodeList, tail) {
		initializeHelp:
		while (true) {
			if (fromIndex < 0) {
				return A2(
					$elm$core$Array$builderToArray,
					false,
					{h: nodeList, f: (len / $elm$core$Array$branchFactor) | 0, g: tail});
			} else {
				var leaf = $elm$core$Array$Leaf(
					A3($elm$core$Elm$JsArray$initialize, $elm$core$Array$branchFactor, fromIndex, fn));
				var $temp$fn = fn,
					$temp$fromIndex = fromIndex - $elm$core$Array$branchFactor,
					$temp$len = len,
					$temp$nodeList = A2($elm$core$List$cons, leaf, nodeList),
					$temp$tail = tail;
				fn = $temp$fn;
				fromIndex = $temp$fromIndex;
				len = $temp$len;
				nodeList = $temp$nodeList;
				tail = $temp$tail;
				continue initializeHelp;
			}
		}
	});
var $elm$core$Basics$remainderBy = _Basics_remainderBy;
var $elm$core$Array$initialize = F2(
	function (len, fn) {
		if (len <= 0) {
			return $elm$core$Array$empty;
		} else {
			var tailLen = len % $elm$core$Array$branchFactor;
			var tail = A3($elm$core$Elm$JsArray$initialize, tailLen, len - tailLen, fn);
			var initialFromIndex = (len - tailLen) - $elm$core$Array$branchFactor;
			return A5($elm$core$Array$initializeHelp, fn, initialFromIndex, len, _List_Nil, tail);
		}
	});
var $elm$core$Basics$True = 0;
var $elm$core$Result$isOk = function (result) {
	if (!result.$) {
		return true;
	} else {
		return false;
	}
};
var $elm$json$Json$Decode$map = _Json_map1;
var $elm$json$Json$Decode$map2 = _Json_map2;
var $elm$json$Json$Decode$succeed = _Json_succeed;
var $elm$virtual_dom$VirtualDom$toHandlerInt = function (handler) {
	switch (handler.$) {
		case 0:
			return 0;
		case 1:
			return 1;
		case 2:
			return 2;
		default:
			return 3;
	}
};
var $elm$browser$Browser$External = function (a) {
	return {$: 1, a: a};
};
var $elm$browser$Browser$Internal = function (a) {
	return {$: 0, a: a};
};
var $elm$core$Basics$identity = function (x) {
	return x;
};
var $elm$browser$Browser$Dom$NotFound = $elm$core$Basics$identity;
var $elm$url$Url$Http = 0;
var $elm$url$Url$Https = 1;
var $elm$url$Url$Url = F6(
	function (protocol, host, port_, path, query, fragment) {
		return {bw: fragment, bz: host, bK: path, bM: port_, bT: protocol, bU: query};
	});
var $elm$core$String$contains = _String_contains;
var $elm$core$String$length = _String_length;
var $elm$core$String$slice = _String_slice;
var $elm$core$String$dropLeft = F2(
	function (n, string) {
		return (n < 1) ? string : A3(
			$elm$core$String$slice,
			n,
			$elm$core$String$length(string),
			string);
	});
var $elm$core$String$indexes = _String_indexes;
var $elm$core$String$isEmpty = function (string) {
	return string === '';
};
var $elm$core$String$left = F2(
	function (n, string) {
		return (n < 1) ? '' : A3($elm$core$String$slice, 0, n, string);
	});
var $elm$core$String$toInt = _String_toInt;
var $elm$url$Url$chompBeforePath = F5(
	function (protocol, path, params, frag, str) {
		if ($elm$core$String$isEmpty(str) || A2($elm$core$String$contains, '@', str)) {
			return $elm$core$Maybe$Nothing;
		} else {
			var _v0 = A2($elm$core$String$indexes, ':', str);
			if (!_v0.b) {
				return $elm$core$Maybe$Just(
					A6($elm$url$Url$Url, protocol, str, $elm$core$Maybe$Nothing, path, params, frag));
			} else {
				if (!_v0.b.b) {
					var i = _v0.a;
					var _v1 = $elm$core$String$toInt(
						A2($elm$core$String$dropLeft, i + 1, str));
					if (_v1.$ === 1) {
						return $elm$core$Maybe$Nothing;
					} else {
						var port_ = _v1;
						return $elm$core$Maybe$Just(
							A6(
								$elm$url$Url$Url,
								protocol,
								A2($elm$core$String$left, i, str),
								port_,
								path,
								params,
								frag));
					}
				} else {
					return $elm$core$Maybe$Nothing;
				}
			}
		}
	});
var $elm$url$Url$chompBeforeQuery = F4(
	function (protocol, params, frag, str) {
		if ($elm$core$String$isEmpty(str)) {
			return $elm$core$Maybe$Nothing;
		} else {
			var _v0 = A2($elm$core$String$indexes, '/', str);
			if (!_v0.b) {
				return A5($elm$url$Url$chompBeforePath, protocol, '/', params, frag, str);
			} else {
				var i = _v0.a;
				return A5(
					$elm$url$Url$chompBeforePath,
					protocol,
					A2($elm$core$String$dropLeft, i, str),
					params,
					frag,
					A2($elm$core$String$left, i, str));
			}
		}
	});
var $elm$url$Url$chompBeforeFragment = F3(
	function (protocol, frag, str) {
		if ($elm$core$String$isEmpty(str)) {
			return $elm$core$Maybe$Nothing;
		} else {
			var _v0 = A2($elm$core$String$indexes, '?', str);
			if (!_v0.b) {
				return A4($elm$url$Url$chompBeforeQuery, protocol, $elm$core$Maybe$Nothing, frag, str);
			} else {
				var i = _v0.a;
				return A4(
					$elm$url$Url$chompBeforeQuery,
					protocol,
					$elm$core$Maybe$Just(
						A2($elm$core$String$dropLeft, i + 1, str)),
					frag,
					A2($elm$core$String$left, i, str));
			}
		}
	});
var $elm$url$Url$chompAfterProtocol = F2(
	function (protocol, str) {
		if ($elm$core$String$isEmpty(str)) {
			return $elm$core$Maybe$Nothing;
		} else {
			var _v0 = A2($elm$core$String$indexes, '#', str);
			if (!_v0.b) {
				return A3($elm$url$Url$chompBeforeFragment, protocol, $elm$core$Maybe$Nothing, str);
			} else {
				var i = _v0.a;
				return A3(
					$elm$url$Url$chompBeforeFragment,
					protocol,
					$elm$core$Maybe$Just(
						A2($elm$core$String$dropLeft, i + 1, str)),
					A2($elm$core$String$left, i, str));
			}
		}
	});
var $elm$core$String$startsWith = _String_startsWith;
var $elm$url$Url$fromString = function (str) {
	return A2($elm$core$String$startsWith, 'http://', str) ? A2(
		$elm$url$Url$chompAfterProtocol,
		0,
		A2($elm$core$String$dropLeft, 7, str)) : (A2($elm$core$String$startsWith, 'https://', str) ? A2(
		$elm$url$Url$chompAfterProtocol,
		1,
		A2($elm$core$String$dropLeft, 8, str)) : $elm$core$Maybe$Nothing);
};
var $elm$core$Basics$never = function (_v0) {
	never:
	while (true) {
		var nvr = _v0;
		var $temp$_v0 = nvr;
		_v0 = $temp$_v0;
		continue never;
	}
};
var $elm$core$Task$Perform = $elm$core$Basics$identity;
var $elm$core$Task$succeed = _Scheduler_succeed;
var $elm$core$Task$init = $elm$core$Task$succeed(0);
var $elm$core$List$foldrHelper = F4(
	function (fn, acc, ctr, ls) {
		if (!ls.b) {
			return acc;
		} else {
			var a = ls.a;
			var r1 = ls.b;
			if (!r1.b) {
				return A2(fn, a, acc);
			} else {
				var b = r1.a;
				var r2 = r1.b;
				if (!r2.b) {
					return A2(
						fn,
						a,
						A2(fn, b, acc));
				} else {
					var c = r2.a;
					var r3 = r2.b;
					if (!r3.b) {
						return A2(
							fn,
							a,
							A2(
								fn,
								b,
								A2(fn, c, acc)));
					} else {
						var d = r3.a;
						var r4 = r3.b;
						var res = (ctr > 500) ? A3(
							$elm$core$List$foldl,
							fn,
							acc,
							$elm$core$List$reverse(r4)) : A4($elm$core$List$foldrHelper, fn, acc, ctr + 1, r4);
						return A2(
							fn,
							a,
							A2(
								fn,
								b,
								A2(
									fn,
									c,
									A2(fn, d, res))));
					}
				}
			}
		}
	});
var $elm$core$List$foldr = F3(
	function (fn, acc, ls) {
		return A4($elm$core$List$foldrHelper, fn, acc, 0, ls);
	});
var $elm$core$List$map = F2(
	function (f, xs) {
		return A3(
			$elm$core$List$foldr,
			F2(
				function (x, acc) {
					return A2(
						$elm$core$List$cons,
						f(x),
						acc);
				}),
			_List_Nil,
			xs);
	});
var $elm$core$Task$andThen = _Scheduler_andThen;
var $elm$core$Task$map = F2(
	function (func, taskA) {
		return A2(
			$elm$core$Task$andThen,
			function (a) {
				return $elm$core$Task$succeed(
					func(a));
			},
			taskA);
	});
var $elm$core$Task$map2 = F3(
	function (func, taskA, taskB) {
		return A2(
			$elm$core$Task$andThen,
			function (a) {
				return A2(
					$elm$core$Task$andThen,
					function (b) {
						return $elm$core$Task$succeed(
							A2(func, a, b));
					},
					taskB);
			},
			taskA);
	});
var $elm$core$Task$sequence = function (tasks) {
	return A3(
		$elm$core$List$foldr,
		$elm$core$Task$map2($elm$core$List$cons),
		$elm$core$Task$succeed(_List_Nil),
		tasks);
};
var $elm$core$Platform$sendToApp = _Platform_sendToApp;
var $elm$core$Task$spawnCmd = F2(
	function (router, _v0) {
		var task = _v0;
		return _Scheduler_spawn(
			A2(
				$elm$core$Task$andThen,
				$elm$core$Platform$sendToApp(router),
				task));
	});
var $elm$core$Task$onEffects = F3(
	function (router, commands, state) {
		return A2(
			$elm$core$Task$map,
			function (_v0) {
				return 0;
			},
			$elm$core$Task$sequence(
				A2(
					$elm$core$List$map,
					$elm$core$Task$spawnCmd(router),
					commands)));
	});
var $elm$core$Task$onSelfMsg = F3(
	function (_v0, _v1, _v2) {
		return $elm$core$Task$succeed(0);
	});
var $elm$core$Task$cmdMap = F2(
	function (tagger, _v0) {
		var task = _v0;
		return A2($elm$core$Task$map, tagger, task);
	});
_Platform_effectManagers['Task'] = _Platform_createManager($elm$core$Task$init, $elm$core$Task$onEffects, $elm$core$Task$onSelfMsg, $elm$core$Task$cmdMap);
var $elm$core$Task$command = _Platform_leaf('Task');
var $elm$core$Task$perform = F2(
	function (toMessage, task) {
		return $elm$core$Task$command(
			A2($elm$core$Task$map, toMessage, task));
	});
var $elm$browser$Browser$application = _Browser_application;
var $author$project$Main$MapTab = 0;
var $author$project$Main$NormalMode = {$: 0};
var $author$project$Domain$Types$Cloudy = 1;
var $author$project$Domain$Types$Morning = 0;
var $elm$core$Dict$RBEmpty_elm_builtin = {$: -2};
var $elm$core$Dict$empty = $elm$core$Dict$RBEmpty_elm_builtin;
var $elm$core$Set$Set_elm_builtin = $elm$core$Basics$identity;
var $elm$core$Set$empty = $elm$core$Dict$empty;
var $author$project$Domain$Types$emptyStats = {aJ: 0, aN: 0, aY: 0};
var $author$project$Domain$Types$baseOf = function (ev) {
	if (!ev.$) {
		var p = ev.a;
		return p.bf;
	} else {
		var a = ev.a;
		return a.bf;
	}
};
var $author$project$Domain$Types$eventIdOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).j;
};
var $author$project$Domain$Types$Afternoon = 1;
var $author$project$Domain$Types$Evening = 2;
var $author$project$Domain$Types$HeroineSpeaker = function (a) {
	return {$: 2, a: a};
};
var $author$project$Domain$Types$Narrator = {$: 0};
var $author$project$Domain$Types$Night = 3;
var $author$project$Domain$Types$PlayerSpeaker = {$: 1};
var $author$project$Domain$Types$Rainy = 2;
var $author$project$Domain$Types$Active = 1;
var $author$project$Domain$Types$ActiveGameEvent = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$Locked = 0;
var $author$project$Domain$Data$firstNodeId = function (nodes) {
	if (nodes.b) {
		var first = nodes.a;
		switch (first.$) {
			case 0:
				var r = first.a;
				return r.j;
			case 1:
				var r = first.a;
				return r.j;
			default:
				var r = first.a;
				return r.j;
		}
	} else {
		return '';
	}
};
var $author$project$Domain$Data$activeEv = F7(
	function (id, heroineId, title, hintTitle, hideUntilFlagMet, prerequisites, nodes) {
		return $author$project$Domain$Types$ActiveGameEvent(
			{
				bf: {
					bs: $author$project$Domain$Data$firstNodeId(nodes),
					ae: 1,
					w: heroineId,
					cv: hideUntilFlagMet,
					cw: hintTitle,
					j: id,
					b_: nodes,
					aE: 0,
					z: title
				},
				bO: prerequisites
			});
	});
var $author$project$Domain$Types$BranchNode = function (a) {
	return {$: 2, a: a};
};
var $author$project$Domain$Data$br = F5(
	function (id, requiredFlags, minTrust, trueNodeId, falseNodeId) {
		return $author$project$Domain$Types$BranchNode(
			{cr: falseNodeId, j: id, cB: minTrust, cF: requiredFlags, cO: trueNodeId});
	});
var $author$project$Domain$Types$ChoiceNode = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Data$ch = F2(
	function (id, choices) {
		return $author$project$Domain$Types$ChoiceNode(
			{as: choices, j: id});
	});
var $author$project$Domain$Types$emptyEffects = {bl: _List_Nil, at: _List_Nil, F: _List_Nil, B: _List_Nil, J: 0, a7: $author$project$Domain$Types$emptyStats, a9: 0};
var $author$project$Domain$Types$emptyPrerequisites = {cp: _List_Nil, cB: $elm$core$Maybe$Nothing, cF: _List_Nil, cG: _List_Nil, cH: _List_Nil, a$: $author$project$Domain$Types$emptyStats};
var $author$project$Domain$Data$itemCond = function (itemId) {
	return $elm$core$Maybe$Just(
		{
			bH: $elm$core$Maybe$Nothing,
			bX: $elm$core$Maybe$Just(itemId)
		});
};
var $author$project$Domain$Types$LineNode = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Data$ln = F4(
	function (id, speaker, text, nextId) {
		return $author$project$Domain$Types$LineNode(
			{av: $elm$core$Maybe$Nothing, aw: $elm$core$Maybe$Nothing, j: id, aV: nextId, aD: $elm$core$Maybe$Nothing, cL: speaker, aG: text});
	});
var $author$project$Domain$Data$lnE = F5(
	function (id, speaker, text, effects, nextId) {
		return $author$project$Domain$Types$LineNode(
			{
				av: $elm$core$Maybe$Just(effects),
				aw: $elm$core$Maybe$Nothing,
				j: id,
				aV: nextId,
				aD: $elm$core$Maybe$Nothing,
				cL: speaker,
				aG: text
			});
	});
var $author$project$Domain$Data$lnS = F6(
	function (id, speaker, expression, sfx, text, nextId) {
		return $author$project$Domain$Types$LineNode(
			{
				av: $elm$core$Maybe$Nothing,
				aw: $elm$core$Maybe$Just(expression),
				j: id,
				aV: nextId,
				aD: $elm$core$Maybe$Just(sfx),
				cL: speaker,
				aG: text
			});
	});
var $elm$core$Basics$negate = function (n) {
	return -n;
};
var $author$project$Domain$Data$opt = F4(
	function (label, condition, effects, targetNodeId) {
		return {bm: condition, av: effects, V: label, cN: targetNodeId};
	});
var $author$project$Domain$Types$Passive = 0;
var $author$project$Domain$Types$PassiveGameEvent = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Data$passiveEv = function (id) {
	return function (heroineId) {
		return function (title) {
			return function (hintTitle) {
				return function (hideUntilFlagMet) {
					return function (locationId) {
						return function (timeWindow) {
							return function (prerequisites) {
								return function (revokesActiveEventIds) {
									return function (nodes) {
										return $author$project$Domain$Types$PassiveGameEvent(
											{
												bf: {
													bs: $author$project$Domain$Data$firstNodeId(nodes),
													ae: 0,
													w: heroineId,
													cv: hideUntilFlagMet,
													cw: hintTitle,
													j: id,
													b_: nodes,
													aE: 0,
													z: title
												},
												ay: locationId,
												bO: prerequisites,
												cJ: revokesActiveEventIds,
												P: timeWindow
											});
									};
								};
							};
						};
					};
				};
			};
		};
	};
};
var $author$project$Domain$Data$events = _List_fromArray(
	[
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_lin_chat1',
		'h_lin',
		'客套的書桌閒聊',
		'她似乎願意聊上兩句',
		false,
		$author$project$Domain$Types$emptyPrerequisites,
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'l1_1',
				$author$project$Domain$Types$Narrator,
				'林詩涵抬頭看了你一眼，指尖仍停在書頁上。',
				$elm$core$Maybe$Just('l1_2')),
				A2(
				$author$project$Domain$Data$ch,
				'l1_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'聊起她手上的古典小說',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									B: _List_fromArray(
										['intel_lin_pref']),
									a9: 5
								})),
						$elm$core$Maybe$Just('l1_3')),
						A4(
						$author$project$Domain$Data$opt,
						'安靜地幫她扶住快倒的書堆',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -5, a9: 3})),
						$elm$core$Maybe$Just('l1_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'l1_3',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'……謝謝你，難得有人不打擾我。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{
						a7: _Utils_update(
							$author$project$Domain$Types$emptyStats,
							{aJ: 1}),
						a9: 2
					}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_lin_chat2',
		'h_lin',
		'共讀的午後',
		'似乎有更自然的話題',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(20),
				cG: _List_fromArray(
					['intel_lin_pref'])
			}),
		_List_fromArray(
			[
				A6(
				$author$project$Domain$Data$lnS,
				'l2_1',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'微笑',
				'soft_chime',
				'今天……要不要坐過來一點？這段描寫我讀了兩次還是覺得好。',
				$elm$core$Maybe$Just('l2_2')),
				A2(
				$author$project$Domain$Data$ch,
				'l2_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'分享自己最近讀到的段落',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									a7: _Utils_update(
										$author$project$Domain$Types$emptyStats,
										{aN: 1}),
									a9: 8
								})),
						$elm$core$Maybe$Just('l2_3')),
						A4(
						$author$project$Domain$Data$opt,
						'反問她最推薦哪一本',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									B: _List_fromArray(
										['intel_lin_secret']),
									a9: 6
								})),
						$elm$core$Maybe$Just('l2_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'l2_3',
				$author$project$Domain$Types$Narrator,
				'窗外的光慢慢挪過桌面，兩人之間的沉默不再尷尬。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 4}),
				$elm$core$Maybe$Nothing)
			])),
		$author$project$Domain$Data$passiveEv('ev_lin_icebreak')('h_lin')('雨聲裡的借書證')('圖書館深處似乎有個契機')(false)('loc_library')(
		{
			ap: _List_fromArray(
				[0, 1]),
			aq: _List_Nil,
			ag: $elm$core$Maybe$Just(12),
			bG: $elm$core$Maybe$Just(2)
		})(
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(5)
			}))(
		_List_fromArray(
			['ev_lin_chat1']))(
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'li_1',
				$author$project$Domain$Types$Narrator,
				'一陣風掠過，她桌上的借書證與書頁一起散落到走道。',
				$elm$core$Maybe$Just('li_2')),
				A2(
				$author$project$Domain$Data$ch,
				'li_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'彎腰替她一張張撿起',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									F: _List_fromArray(
										['FLAG_LIN_ICEBROKEN']),
									a9: 12
								})),
						$elm$core$Maybe$Just('li_3')),
						A4(
						$author$project$Domain$Data$opt,
						'出聲提醒她東西掉了',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 6})),
						$elm$core$Maybe$Just('li_3'))
					])),
				A5(
				$author$project$Domain$Data$br,
				'li_3',
				_List_fromArray(
					['FLAG_LIN_ICEBROKEN']),
				$elm$core$Maybe$Nothing,
				'li_4',
				'li_5'),
				A5(
				$author$project$Domain$Data$lnE,
				'li_4',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'你……不以為我麻煩嗎？那，這本也借你吧。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{
						B: _List_fromArray(
							['intel_lin_secret']),
						a9: 5
					}),
				$elm$core$Maybe$Nothing),
				A5(
				$author$project$Domain$Data$lnE,
				'li_5',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'啊，謝謝你提醒。我自己來就好。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 2}),
				$elm$core$Maybe$Nothing)
			])),
		$author$project$Domain$Data$passiveEv('ev_lin_umbrella')('h_lin')('傘下的約定')('雨天傍晚・圖書館')(false)('loc_library')(
		{
			ap: _List_fromArray(
				[1, 2]),
			aq: _List_fromArray(
				[2]),
			ag: $elm$core$Maybe$Just(10),
			bG: $elm$core$Maybe$Just(1)
		})(
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cp: _List_fromArray(
					['ev_lin_icebreak'])
			}))(
		_List_fromArray(
			['ev_lin_chat2']))(
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'lu_1',
				$author$project$Domain$Types$Narrator,
				'傍晚的雨忽然落下，林詩涵站在門簷下，望著越下越大的雨。',
				$elm$core$Maybe$Just('lu_2')),
				A2(
				$author$project$Domain$Data$ch,
				'lu_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'遞出折疊傘：『先用我的吧』',
						$author$project$Domain$Data$itemCond('item_umbrella'),
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									at: _List_fromArray(
										['item_umbrella']),
									F: _List_fromArray(
										['FLAG_UMBRELLA_BORROWER']),
									a9: 15
								})),
						$elm$core$Maybe$Just('lu_3')),
						A4(
						$author$project$Domain$Data$opt,
						'邀她一起淋雨跑回去',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -5, a9: 6})),
						$elm$core$Maybe$Just('lu_3'))
					])),
				A5(
				$author$project$Domain$Data$br,
				'lu_3',
				_List_fromArray(
					['FLAG_UMBRELLA_BORROWER']),
				$elm$core$Maybe$Nothing,
				'lu_4',
				'lu_5'),
				A5(
				$author$project$Domain$Data$lnE,
				'lu_4',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'改天換我撐傘送你……這句話，我會記住。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 5}),
				$elm$core$Maybe$Nothing),
				A5(
				$author$project$Domain$Data$lnE,
				'lu_5',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'哈哈，你倒是比還勇敢。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 2}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_lin_hurt',
		'h_lin',
		'沒說完的話',
		'某個話題需要謹慎',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(30)
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'lh_1',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'我……有時候會想，是不是只會讀書，其實什麼都不會。',
				$elm$core$Maybe$Just('lh_2')),
				A2(
				$author$project$Domain$Data$ch,
				'lh_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'『讀書最重要，別想太多。』',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									F: _List_fromArray(
										['FLAG_HURT_LIN']),
									a9: -10
								})),
						$elm$core$Maybe$Just('lh_3')),
						A4(
						$author$project$Domain$Data$opt,
						'放下書，認真聽她把話說完',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									B: _List_fromArray(
										['intel_lin_secret']),
									a9: 8
								})),
						$elm$core$Maybe$Just('lh_3'))
					])),
				A4($author$project$Domain$Data$ln, 'lh_3', $author$project$Domain$Types$Narrator, '她的眼神微微一沉，空氣安靜了下來。', $elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_lin_apology',
		'h_lin',
		'補償・真誠的歉意',
		'尚未說完',
		true,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cF: _List_fromArray(
					['FLAG_HURT_LIN']),
				cH: _List_fromArray(
					['item_apology'])
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'la_1',
				$author$project$Domain$Types$PlayerSpeaker,
				'那天是我太急躁了，對不起。我其實很想聽你說完。',
				$elm$core$Maybe$Just('la_2')),
				A2(
				$author$project$Domain$Data$ch,
				'la_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'遞上道歉點心禮盒',
						$author$project$Domain$Data$itemCond('item_apology'),
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									bl: _List_fromArray(
										['FLAG_HURT_LIN']),
									at: _List_fromArray(
										['item_apology']),
									a9: 10
								})),
						$elm$core$Maybe$Just('la_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'la_3',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'……我收下了。下一次，換我慢慢說給你聽。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 5}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_lin_final',
		'h_lin',
		'書籤的去向',
		'關係似乎來到臨界點',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cp: _List_fromArray(
					['ev_lin_icebreak']),
				cB: $elm$core$Maybe$Just(45),
				cG: _List_fromArray(
					['intel_lin_secret'])
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'lf_1',
				$author$project$Domain$Types$HeroineSpeaker('h_lin'),
				'三週過得比我想像中快。你……還願意繼續和我一起看書嗎？',
				$elm$core$Maybe$Just('lf_2')),
				A2(
				$author$project$Domain$Data$ch,
				'lf_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'牽起她的手，約定一起走下去',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									F: _List_fromArray(
										['FLAG_EXCLUSIVE_LIN']),
									a9: 30
								})),
						$elm$core$Maybe$Just('lf_3')),
						A4(
						$author$project$Domain$Data$opt,
						'把親手做的書籤留在她手心',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 12})),
						$elm$core$Maybe$Just('lf_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'lf_3',
				$author$project$Domain$Types$Narrator,
				'她把書籤夾進了兩人都讀過的那一頁。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 5}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_yuxi_chat1',
		'h_yuxi',
		'跑道邊的閒聊',
		'她似乎想聊兩句',
		false,
		$author$project$Domain$Types$emptyPrerequisites,
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'y1_1',
				$author$project$Domain$Types$Narrator,
				'江宥希擦著汗走過來，笑得爽朗：「今天也來跑？」',
				$elm$core$Maybe$Just('y1_2')),
				A2(
				$author$project$Domain$Data$ch,
				'y1_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'稱讚她的跑姿',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 5})),
						$elm$core$Maybe$Just('y1_3')),
						A4(
						$author$project$Domain$Data$opt,
						'請教熱身流程',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									a7: _Utils_update(
										$author$project$Domain$Types$emptyStats,
										{aY: 1}),
									a9: 4
								})),
						$elm$core$Maybe$Just('y1_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'y1_3',
				$author$project$Domain$Types$HeroineSpeaker('h_yuxi'),
				'嘿，別客氣，下次一起跑啊！',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 2}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_yuxi_chat2',
		'h_yuxi',
		'並肩的節奏',
		'體格累積開啟了新話題',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(20),
				a$: _Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aY: 6})
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'y2_1',
				$author$project$Domain$Types$HeroineSpeaker('h_yuxi'),
				'你最近體力變好了嘛，要不要試試我的間歇課表？',
				$elm$core$Maybe$Just('y2_2')),
				A2(
				$author$project$Domain$Data$ch,
				'y2_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'陪她加練一組',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -10, a9: 8})),
						$elm$core$Maybe$Just('y2_3')),
						A4(
						$author$project$Domain$Data$opt,
						'在場邊替她計時',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									B: _List_fromArray(
										['intel_yuxi_pref']),
									a9: 6
								})),
						$elm$core$Maybe$Just('y2_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'y2_3',
				$author$project$Domain$Types$Narrator,
				'兩人的呼吸漸漸合上同一個拍子。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 4}),
				$elm$core$Maybe$Nothing)
			])),
		$author$project$Domain$Data$passiveEv('ev_yuxi_icebreak')('h_yuxi')('扭傷的腳踝')('健身房午後・關鍵')(false)('loc_gym')(
		{
			ap: _List_fromArray(
				[1, 2]),
			aq: _List_Nil,
			ag: $elm$core$Maybe$Just(11),
			bG: $elm$core$Maybe$Just(2)
		})(
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(5)
			}))(
		_List_fromArray(
			['ev_yuxi_chat1']))(
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'yi_1',
				$author$project$Domain$Types$Narrator,
				'江宥希在器械旁停下來，扶著腳踝皺了眉。',
				$elm$core$Maybe$Just('yi_2')),
				A2(
				$author$project$Domain$Data$ch,
				'yi_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'貼上運動肌貼，陪她慢慢復健',
						$author$project$Domain$Data$itemCond('item_tape'),
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									at: _List_fromArray(
										['item_tape']),
									F: _List_fromArray(
										['FLAG_YUHSI_TAPED']),
									a9: 14
								})),
						$elm$core$Maybe$Just('yi_3')),
						A4(
						$author$project$Domain$Data$opt,
						'跑去保健室拿冰袋',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -5, a9: 8})),
						$elm$core$Maybe$Just('yi_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'yi_3',
				$author$project$Domain$Types$HeroineSpeaker('h_yuxi'),
				'……謝啦。其實我一直怕拖累大家。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{
						B: _List_fromArray(
							['intel_yuxi_secret']),
						a9: 4
					}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_yuxi_hurt',
		'h_yuxi',
		'被比較的成績',
		'別踩到她的地雷',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(30)
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'yh_1',
				$author$project$Domain$Types$HeroineSpeaker('h_yuxi'),
				'教練說我這季最好成績沒進步……你覺得我很慢吧？',
				$elm$core$Maybe$Just('yh_2')),
				A2(
				$author$project$Domain$Data$ch,
				'yh_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'『你今年好像變慢了？』',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									F: _List_fromArray(
										['FLAG_HURT_YUHSI']),
									a9: -12
								})),
						$elm$core$Maybe$Just('yh_3')),
						A4(
						$author$project$Domain$Data$opt,
						'『你一直都很努力，我都看得出來』',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 10})),
						$elm$core$Maybe$Just('yh_3'))
					])),
				A4($author$project$Domain$Data$ln, 'yh_3', $author$project$Domain$Types$Narrator, '她別過臉，用力握了握拳。', $elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_yuxi_apology',
		'h_yuxi',
		'補償・跑道上的道歉',
		'尚未說完',
		true,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cF: _List_fromArray(
					['FLAG_HURT_YUHSI']),
				cH: _List_fromArray(
					['item_apology'])
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'ya_1',
				$author$project$Domain$Types$PlayerSpeaker,
				'上次的話說得太輕率了，我收回。對不起。',
				$elm$core$Maybe$Just('ya_2')),
				A2(
				$author$project$Domain$Data$ch,
				'ya_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'把道歉點心禮盒交給她',
						$author$project$Domain$Data$itemCond('item_apology'),
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									bl: _List_fromArray(
										['FLAG_HURT_YUHSI']),
									at: _List_fromArray(
										['item_apology']),
									a9: 15
								})),
						$elm$core$Maybe$Just('ya_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'ya_3',
				$author$project$Domain$Types$HeroineSpeaker('h_yuxi'),
				'哼……行吧，下次陪我跑完一整圈再說。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 6}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_yuxi_final',
		'h_yuxi',
		'終點線之後',
		'體格與信任都到位了',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cp: _List_fromArray(
					['ev_yuxi_icebreak']),
				cB: $elm$core$Maybe$Just(45),
				a$: _Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aY: 12})
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'yf_1',
				$author$project$Domain$Types$HeroineSpeaker('h_yuxi'),
				'最後一場練習賽結束了。我跑完的時候，第一個想找的人是你。',
				$elm$core$Maybe$Just('yf_2')),
				A2(
				$author$project$Domain$Data$ch,
				'yf_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'在終點線牽住她',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									F: _List_fromArray(
										['FLAG_EXCLUSIVE_YUHSI']),
									a9: 30
								})),
						$elm$core$Maybe$Just('yf_3')),
						A4(
						$author$project$Domain$Data$opt,
						'把運動毛巾遞給她',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 12})),
						$elm$core$Maybe$Just('yf_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'yf_3',
				$author$project$Domain$Types$Narrator,
				'夕陽把兩個人的影子拉得很長。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 5}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_su_chat1',
		'h_su',
		'吧檯前的招呼',
		'似乎能搭上話',
		false,
		$author$project$Domain$Types$emptyPrerequisites,
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				's1_1',
				$author$project$Domain$Types$Narrator,
				'蘇語桐把一杯拿鐵推到你面前：「今天也來報到啦？」',
				$elm$core$Maybe$Just('s1_2')),
				A2(
				$author$project$Domain$Data$ch,
				's1_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'稱讚她調的拿鐵',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									B: _List_fromArray(
										['intel_su_pref']),
									a9: 5
								})),
						$elm$core$Maybe$Just('s1_3')),
						A4(
						$author$project$Domain$Data$opt,
						'問今日推薦的甜點',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 4})),
						$elm$core$Maybe$Just('s1_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				's1_3',
				$author$project$Domain$Types$HeroineSpeaker('h_su'),
				'記得你的口味喔，下次不用說我也會準備。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{
						a7: _Utils_update(
							$author$project$Domain$Types$emptyStats,
							{aJ: 1}),
						a9: 2
					}),
				$elm$core$Maybe$Nothing)
			])),
		$author$project$Domain$Data$passiveEv('ev_su_icebreak')('h_su')('打翻的拿鐵')('咖啡廳白天・契機')(false)('loc_cafe')(
		{
			ap: _List_fromArray(
				[0, 1]),
			aq: _List_Nil,
			ag: $elm$core$Maybe$Just(9),
			bG: $elm$core$Maybe$Just(1)
		})(
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cB: $elm$core$Maybe$Just(5)
			}))(
		_List_fromArray(
			['ev_su_chat1']))(
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'si_1',
				$author$project$Domain$Types$Narrator,
				'托盤一晃，熱拿鐵潑在吧檯上，蘇語桐愣了一下。',
				$elm$core$Maybe$Just('si_2')),
				A2(
				$author$project$Domain$Data$ch,
				'si_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'立刻遞上面紙，幫忙收拾',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 14})),
						$elm$core$Maybe$Just('si_3')),
						A4(
						$author$project$Domain$Data$opt,
						'先去後場拿拖把',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -5, a9: 8})),
						$elm$core$Maybe$Just('si_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'si_3',
				$author$project$Domain$Types$HeroineSpeaker('h_su'),
				'……你手腳挺快的嘛。謝了，這杯我請你。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{
						B: _List_fromArray(
							['intel_su_secret']),
						a9: 5
					}),
				$elm$core$Maybe$Nothing)
			])),
		$author$project$Domain$Data$passiveEv('ev_su_secret')('h_su')('打烊後的街燈')('咖啡廳夜晚・深談')(false)('loc_cafe')(
		{
			ap: _List_fromArray(
				[2, 3]),
			aq: _List_Nil,
			ag: $elm$core$Maybe$Just(15),
			bG: $elm$core$Maybe$Just(5)
		})(
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cp: _List_fromArray(
					['ev_su_icebreak']),
				cG: _List_fromArray(
					['intel_su_pref'])
			}))(_List_Nil)(
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'ss_1',
				$author$project$Domain$Types$Narrator,
				'最後一位客人離開，店裡只剩下一盞暖黃的燈。',
				$elm$core$Maybe$Just('ss_2')),
				A2(
				$author$project$Domain$Data$ch,
				'ss_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'留下來陪她聊到打烊',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -10, a9: 16})),
						$elm$core$Maybe$Just('ss_3')),
						A4(
						$author$project$Domain$Data$opt,
						'幫她洗完最後一批杯子',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{J: -5, a9: 10})),
						$elm$core$Maybe$Just('ss_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'ss_3',
				$author$project$Domain$Types$HeroineSpeaker('h_su'),
				'其實……我想攢錢出國學設計，一直沒敢跟人說。',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 6}),
				$elm$core$Maybe$Nothing)
			])),
		A7(
		$author$project$Domain$Data$activeEv,
		'ev_su_final',
		'h_su',
		'屬於兩人的菜單',
		'魅力與信任都到位了',
		false,
		_Utils_update(
			$author$project$Domain$Types$emptyPrerequisites,
			{
				cp: _List_fromArray(
					['ev_su_icebreak']),
				cB: $elm$core$Maybe$Just(45),
				a$: _Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aJ: 12})
			}),
		_List_fromArray(
			[
				A4(
				$author$project$Domain$Data$ln,
				'sf_1',
				$author$project$Domain$Types$HeroineSpeaker('h_su'),
				'我幫你留了靠窗的位置。三週了，你還是每天都來。',
				$elm$core$Maybe$Just('sf_2')),
				A2(
				$author$project$Domain$Data$ch,
				'sf_2',
				_List_fromArray(
					[
						A4(
						$author$project$Domain$Data$opt,
						'在打烊的燈下向她告白',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{
									F: _List_fromArray(
										['FLAG_EXCLUSIVE_SU']),
									a9: 30
								})),
						$elm$core$Maybe$Just('sf_3')),
						A4(
						$author$project$Domain$Data$opt,
						'約定出國後也保持聯絡',
						$elm$core$Maybe$Nothing,
						$elm$core$Maybe$Just(
							_Utils_update(
								$author$project$Domain$Types$emptyEffects,
								{a9: 12})),
						$elm$core$Maybe$Just('sf_3'))
					])),
				A5(
				$author$project$Domain$Data$lnE,
				'sf_3',
				$author$project$Domain$Types$Narrator,
				'她在菜單背面寫下了一句：「下次也一起。」',
				_Utils_update(
					$author$project$Domain$Types$emptyEffects,
					{a9: 5}),
				$elm$core$Maybe$Nothing)
			]))
	]);
var $elm$core$Dict$Black = 1;
var $elm$core$Dict$RBNode_elm_builtin = F5(
	function (a, b, c, d, e) {
		return {$: -1, a: a, b: b, c: c, d: d, e: e};
	});
var $elm$core$Dict$Red = 0;
var $elm$core$Dict$balance = F5(
	function (color, key, value, left, right) {
		if ((right.$ === -1) && (!right.a)) {
			var _v1 = right.a;
			var rK = right.b;
			var rV = right.c;
			var rLeft = right.d;
			var rRight = right.e;
			if ((left.$ === -1) && (!left.a)) {
				var _v3 = left.a;
				var lK = left.b;
				var lV = left.c;
				var lLeft = left.d;
				var lRight = left.e;
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					0,
					key,
					value,
					A5($elm$core$Dict$RBNode_elm_builtin, 1, lK, lV, lLeft, lRight),
					A5($elm$core$Dict$RBNode_elm_builtin, 1, rK, rV, rLeft, rRight));
			} else {
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					color,
					rK,
					rV,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, key, value, left, rLeft),
					rRight);
			}
		} else {
			if ((((left.$ === -1) && (!left.a)) && (left.d.$ === -1)) && (!left.d.a)) {
				var _v5 = left.a;
				var lK = left.b;
				var lV = left.c;
				var _v6 = left.d;
				var _v7 = _v6.a;
				var llK = _v6.b;
				var llV = _v6.c;
				var llLeft = _v6.d;
				var llRight = _v6.e;
				var lRight = left.e;
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					0,
					lK,
					lV,
					A5($elm$core$Dict$RBNode_elm_builtin, 1, llK, llV, llLeft, llRight),
					A5($elm$core$Dict$RBNode_elm_builtin, 1, key, value, lRight, right));
			} else {
				return A5($elm$core$Dict$RBNode_elm_builtin, color, key, value, left, right);
			}
		}
	});
var $elm$core$Basics$compare = _Utils_compare;
var $elm$core$Dict$insertHelp = F3(
	function (key, value, dict) {
		if (dict.$ === -2) {
			return A5($elm$core$Dict$RBNode_elm_builtin, 0, key, value, $elm$core$Dict$RBEmpty_elm_builtin, $elm$core$Dict$RBEmpty_elm_builtin);
		} else {
			var nColor = dict.a;
			var nKey = dict.b;
			var nValue = dict.c;
			var nLeft = dict.d;
			var nRight = dict.e;
			var _v1 = A2($elm$core$Basics$compare, key, nKey);
			switch (_v1) {
				case 0:
					return A5(
						$elm$core$Dict$balance,
						nColor,
						nKey,
						nValue,
						A3($elm$core$Dict$insertHelp, key, value, nLeft),
						nRight);
				case 1:
					return A5($elm$core$Dict$RBNode_elm_builtin, nColor, nKey, value, nLeft, nRight);
				default:
					return A5(
						$elm$core$Dict$balance,
						nColor,
						nKey,
						nValue,
						nLeft,
						A3($elm$core$Dict$insertHelp, key, value, nRight));
			}
		}
	});
var $elm$core$Dict$insert = F3(
	function (key, value, dict) {
		var _v0 = A3($elm$core$Dict$insertHelp, key, value, dict);
		if ((_v0.$ === -1) && (!_v0.a)) {
			var _v1 = _v0.a;
			var k = _v0.b;
			var v = _v0.c;
			var l = _v0.d;
			var r = _v0.e;
			return A5($elm$core$Dict$RBNode_elm_builtin, 1, k, v, l, r);
		} else {
			var x = _v0;
			return x;
		}
	});
var $elm$core$Dict$fromList = function (assocs) {
	return A3(
		$elm$core$List$foldl,
		F2(
			function (_v0, dict) {
				var key = _v0.a;
				var value = _v0.b;
				return A3($elm$core$Dict$insert, key, value, dict);
			}),
		$elm$core$Dict$empty,
		assocs);
};
var $author$project$Domain$Types$Sunny = 0;
var $author$project$Domain$Data$sched = F4(
	function (isHoliday, slot, allowedWeathers, locationId) {
		return {aq: allowedWeathers, aO: isHoliday, ay: locationId, aj: slot};
	});
var $author$project$Domain$Data$heroines = _List_fromArray(
	[
		{
		aH: '總是窩在圖書館靠窗位置的文靜學妹，對古典文學有著近乎固執的熱情。',
		cs: 'ev_lin_final',
		cx: 'ev_lin_icebreak',
		j: 'h_lin',
		e: '林詩涵',
		aU: _List_fromArray(
			['FLAG_HURT_LIN']),
		a1: _List_fromArray(
			[
				A4($author$project$Domain$Data$sched, false, 0, _List_Nil, 'loc_library'),
				A4($author$project$Domain$Data$sched, false, 1, _List_Nil, 'loc_library'),
				A4(
				$author$project$Domain$Data$sched,
				false,
				2,
				_List_fromArray(
					[2]),
				'loc_library'),
				A4($author$project$Domain$Data$sched, true, 0, _List_Nil, 'loc_library'),
				A4(
				$author$project$Domain$Data$sched,
				true,
				1,
				_List_fromArray(
					[0, 1]),
				'loc_cafe'),
				A4($author$project$Domain$Data$sched, true, 2, _List_Nil, 'loc_park')
			]),
		A: 0,
		b7: $elm$core$Set$empty
	},
		{
		aH: '田徑社的陽光學姐，跑步時像永遠不會累，卻藏著對傷勢的不安。',
		cs: 'ev_yuxi_final',
		cx: 'ev_yuxi_icebreak',
		j: 'h_yuxi',
		e: '江宥希',
		aU: _List_fromArray(
			['FLAG_HURT_YUHSI']),
		a1: _List_fromArray(
			[
				A4($author$project$Domain$Data$sched, false, 0, _List_Nil, 'loc_park'),
				A4($author$project$Domain$Data$sched, false, 1, _List_Nil, 'loc_gym'),
				A4($author$project$Domain$Data$sched, false, 2, _List_Nil, 'loc_gym'),
				A4(
				$author$project$Domain$Data$sched,
				true,
				0,
				_List_fromArray(
					[0, 1]),
				'loc_park'),
				A4($author$project$Domain$Data$sched, true, 1, _List_Nil, 'loc_gym'),
				A4($author$project$Domain$Data$sched, true, 2, _List_Nil, 'loc_mall')
			]),
		A: 0,
		b7: $elm$core$Set$empty
	},
		{
		aH: '在街角咖啡廳工讀的時尚系女孩，記得每一位客人的口味，卻不太談自己的事。',
		cs: 'ev_su_final',
		cx: 'ev_su_icebreak',
		j: 'h_su',
		e: '蘇語桐',
		aU: _List_fromArray(
			['FLAG_HURT_SU']),
		a1: _List_fromArray(
			[
				A4($author$project$Domain$Data$sched, false, 0, _List_Nil, 'loc_cafe'),
				A4($author$project$Domain$Data$sched, false, 1, _List_Nil, 'loc_cafe'),
				A4($author$project$Domain$Data$sched, false, 2, _List_Nil, 'loc_cafe'),
				A4($author$project$Domain$Data$sched, true, 0, _List_Nil, 'loc_cafe'),
				A4(
				$author$project$Domain$Data$sched,
				true,
				1,
				_List_fromArray(
					[2]),
				'loc_cafe'),
				A4($author$project$Domain$Data$sched, true, 2, _List_Nil, 'loc_cafe'),
				A4($author$project$Domain$Data$sched, true, 3, _List_Nil, 'loc_cafe')
			]),
		A: 0,
		b7: $elm$core$Set$empty
	}
	]);
var $author$project$Domain$Types$PreferenceIntel = 1;
var $author$project$Domain$Types$ScheduleIntel = 0;
var $author$project$Domain$Types$SecretIntel = 2;
var $author$project$Domain$Data$intels = _List_fromArray(
	[
		{aa: 0, w: 'h_lin', j: 'intel_lin_sched', aF: '平日白天幾乎都在圖書館二樓靠窗座位。'},
		{aa: 1, w: 'h_lin', j: 'intel_lin_pref', aF: '喜歡有人真誠聊書，不喜歡被敷衍『讀書最重要』。'},
		{aa: 2, w: 'h_lin', j: 'intel_lin_secret', aF: '其實害怕自己只會讀書、不懂與人相處。'},
		{aa: 0, w: 'h_yuxi', j: 'intel_yuxi_sched', aF: '放學後會在健身房做復健訓練。'},
		{aa: 1, w: 'h_yuxi', j: 'intel_yuxi_pref', aF: '重視有人陪她慢慢跑，不愛被拿成績比較。'},
		{aa: 2, w: 'h_yuxi', j: 'intel_yuxi_secret', aF: '舊傷一直沒好，擔心拖累社團。'},
		{aa: 0, w: 'h_su', j: 'intel_su_sched', aF: '咖啡廳幾乎全天都在，打烊後偶爾留在店裡。'},
		{aa: 1, w: 'h_su', j: 'intel_su_pref', aF: '偏愛手沖黑咖啡，會記得幫忙收拾的人。'},
		{aa: 2, w: 'h_su', j: 'intel_su_secret', aF: '想攢錢出國學設計，一直不敢提起。'}
	]);
var $author$project$Domain$Types$ApologyGift = 2;
var $author$project$Domain$Types$EfficiencyGear = 3;
var $author$project$Domain$Types$EventKey = 0;
var $author$project$Domain$Types$IntelGuide = 4;
var $author$project$Domain$Types$StaminaSupply = 1;
var $author$project$Domain$Data$actWith = F6(
	function (id, label, staminaDelta, moneyDelta, statRewards, grantIntelIds) {
		return {aL: 1, B: grantIntelIds, j: id, V: label, aT: moneyDelta, J: staminaDelta, a7: statRewards};
	});
var $author$project$Domain$Data$act = F4(
	function (id, label, staminaDelta, moneyDelta) {
		return A6($author$project$Domain$Data$actWith, id, label, staminaDelta, moneyDelta, $author$project$Domain$Types$emptyStats, _List_Nil);
	});
var $author$project$Domain$Data$shop = F7(
	function (itemId, name, price, category, staminaRestore, dailyUseLimit, description) {
		return {aa: category, ac: dailyUseLimit, i: description, H: itemId, e: name, aB: price, b0: staminaRestore};
	});
var $author$project$Domain$Data$locations = _List_fromArray(
	[
		{
		ch: _List_fromArray(
			[
				A6(
				$author$project$Domain$Data$actWith,
				'act_read',
				'博覽群書',
				-30,
				0,
				_Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aN: 3}),
				_List_Nil),
				A6(
				$author$project$Domain$Data$actWith,
				'act_ask_lin',
				'向管理員打聽',
				-15,
				0,
				$author$project$Domain$Types$emptyStats,
				_List_fromArray(
					['intel_lin_sched', 'intel_lin_pref', 'intel_lin_secret'])),
				A4($author$project$Domain$Data$act, 'act_rest_library', '靠窗小憩', 25, 0)
			]),
		j: 'loc_library',
		e: '圖書館',
		ai: _List_Nil
	},
		{
		ch: _List_fromArray(
			[
				A6(
				$author$project$Domain$Data$actWith,
				'act_train',
				'重量訓練',
				-30,
				0,
				_Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aY: 3}),
				_List_Nil),
				A6(
				$author$project$Domain$Data$actWith,
				'act_ask_yuxi',
				'打聽田徑社消息',
				-15,
				0,
				$author$project$Domain$Types$emptyStats,
				_List_fromArray(
					['intel_yuxi_sched', 'intel_yuxi_pref', 'intel_yuxi_secret'])),
				A4($author$project$Domain$Data$act, 'act_rest_gym', '拉伸休息', 25, 0)
			]),
		j: 'loc_gym',
		e: '健身房',
		ai: _List_fromArray(
			[
				A7($author$project$Domain$Data$shop, 'item_tape', '運動肌貼', 180, 0, $elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing, '江宥希復健時用得上，也是探班關鍵道具。'),
				A7(
				$author$project$Domain$Data$shop,
				'item_drink',
				'提神飲料',
				200,
				1,
				$elm$core$Maybe$Just(25),
				$elm$core$Maybe$Just(2),
				'不改消耗時間格，立即回復 25 體力（每日限 2 次）。')
			])
	},
		{
		ch: _List_fromArray(
			[
				A4($author$project$Domain$Data$act, 'act_barista', '吧檯工讀', -40, 800),
				A6(
				$author$project$Domain$Data$actWith,
				'act_observe',
				'觀察穿搭',
				-30,
				0,
				_Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aJ: 3}),
				_List_Nil),
				A6(
				$author$project$Domain$Data$actWith,
				'act_ask_su',
				'向常客打聽',
				-15,
				0,
				$author$project$Domain$Types$emptyStats,
				_List_fromArray(
					['intel_su_sched', 'intel_su_pref', 'intel_su_secret']))
			]),
		j: 'loc_cafe',
		e: '咖啡廳',
		ai: _List_fromArray(
			[
				A7(
				$author$project$Domain$Data$shop,
				'item_coffee',
				'手沖黑咖啡',
				200,
				1,
				$elm$core$Maybe$Just(30),
				$elm$core$Maybe$Just(2),
				'0 時間格，回復 30 體力（每日限 2 次）。'),
				A7($author$project$Domain$Data$shop, 'item_apology', '道歉點心禮盒', 800, 2, $elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing, '補償事件必備，可消除一則負面心結旗標。')
			])
	},
		{
		ch: _List_fromArray(
			[
				A4($author$project$Domain$Data$act, 'act_parttime', '促銷打工', -40, 800),
				A6(
				$author$project$Domain$Data$actWith,
				'act_groom',
				'打理儀容',
				-30,
				0,
				_Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aJ: 3}),
				_List_Nil)
			]),
		j: 'loc_mall',
		e: '商店街',
		ai: _List_fromArray(
			[
				A7($author$project$Domain$Data$shop, 'item_umbrella', '折疊傘', 150, 0, $elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing, '雨天傍晚事件關鍵道具。'),
				A7($author$project$Domain$Data$shop, 'item_apology', '道歉點心禮盒', 800, 2, $elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing, '補償事件必備，可消除一則負面心結旗標。'),
				A7($author$project$Domain$Data$shop, 'item_gear', '高效能學習組', 1800, 3, $elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing, '持有後，所有鍛鍊與自習的數值加成加倍。'),
				A7($author$project$Domain$Data$shop, 'item_intel_guide', '情報月刊', 300, 4, $elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing, '0 時間格，直接解鎖一則尚未取得的情報。')
			])
	},
		{
		ch: _List_fromArray(
			[
				A6(
				$author$project$Domain$Data$actWith,
				'act_jog',
				'晨跑鍛鍊',
				-30,
				0,
				_Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aY: 3}),
				_List_Nil),
				A4($author$project$Domain$Data$act, 'act_rest_park', '草地上休息', 25, 0)
			]),
		j: 'loc_park',
		e: '公園',
		ai: _List_Nil
	},
		{
		ch: _List_fromArray(
			[
				A4($author$project$Domain$Data$act, 'act_rest_home', '提早休息', 25, 0),
				A6(
				$author$project$Domain$Data$actWith,
				'act_notes',
				'整理讀書筆記',
				-15,
				0,
				_Utils_update(
					$author$project$Domain$Types$emptyStats,
					{aN: 2}),
				_List_Nil)
			]),
		j: 'loc_home',
		e: '家裡',
		ai: _List_Nil
	}
	]);
var $author$project$Domain$Data$initialState = {
	cf: $elm$core$Maybe$Nothing,
	ab: {ad: 1, aM: 35, aO: false, ag: 21, aj: 0, ao: 1},
	ck: 'loc_library',
	bo: $elm$core$Dict$empty,
	co: $elm$core$Maybe$Nothing,
	T: $elm$core$Dict$fromList(
		A2(
			$elm$core$List$map,
			function (e) {
				return _Utils_Tuple2(
					$author$project$Domain$Types$eventIdOf(e),
					e);
			},
			$author$project$Domain$Data$events)),
	bv: {
		aR: 1,
		a4: _List_fromArray(
			[
				{
				au: 0,
				w: $elm$core$Maybe$Just('h_lin'),
				a3: 0
			}
			])
	},
	U: $elm$core$Dict$fromList(
		A2(
			$elm$core$List$map,
			function (h) {
				return _Utils_Tuple2(h.j, h);
			},
			$author$project$Domain$Data$heroines)),
	bB: $elm$core$Dict$fromList(
		A2(
			$elm$core$List$map,
			function (i) {
				return _Utils_Tuple2(i.j, i);
			},
			$author$project$Domain$Data$intels)),
	cA: $elm$core$Maybe$Nothing,
	az: $elm$core$Dict$fromList(
		A2(
			$elm$core$List$map,
			function (l) {
				return _Utils_Tuple2(l.j, l);
			},
			$author$project$Domain$Data$locations)),
	o: {ct: $elm$core$Set$empty, bC: $elm$core$Dict$empty, ah: 100, aA: 1200, X: 100, Y: $author$project$Domain$Types$emptyStats},
	cK: 20261227
};
var $author$project$Domain$Types$Available = 1;
var $author$project$Domain$Types$Completed = 2;
var $elm$core$List$any = F2(
	function (isOkay, list) {
		any:
		while (true) {
			if (!list.b) {
				return false;
			} else {
				var x = list.a;
				var xs = list.b;
				if (isOkay(x)) {
					return true;
				} else {
					var $temp$isOkay = isOkay,
						$temp$list = xs;
					isOkay = $temp$isOkay;
					list = $temp$list;
					continue any;
				}
			}
		}
	});
var $elm$core$Basics$composeL = F3(
	function (g, f, x) {
		return g(
			f(x));
	});
var $elm$core$Basics$not = _Basics_not;
var $elm$core$List$all = F2(
	function (isOkay, list) {
		return !A2(
			$elm$core$List$any,
			A2($elm$core$Basics$composeL, $elm$core$Basics$not, isOkay),
			list);
	});
var $elm$core$Basics$ge = _Utils_ge;
var $elm$core$Dict$get = F2(
	function (targetKey, dict) {
		get:
		while (true) {
			if (dict.$ === -2) {
				return $elm$core$Maybe$Nothing;
			} else {
				var key = dict.b;
				var value = dict.c;
				var left = dict.d;
				var right = dict.e;
				var _v1 = A2($elm$core$Basics$compare, targetKey, key);
				switch (_v1) {
					case 0:
						var $temp$targetKey = targetKey,
							$temp$dict = left;
						targetKey = $temp$targetKey;
						dict = $temp$dict;
						continue get;
					case 1:
						return $elm$core$Maybe$Just(value);
					default:
						var $temp$targetKey = targetKey,
							$temp$dict = right;
						targetKey = $temp$targetKey;
						dict = $temp$dict;
						continue get;
				}
			}
		}
	});
var $elm$core$Dict$member = F2(
	function (key, dict) {
		var _v0 = A2($elm$core$Dict$get, key, dict);
		if (!_v0.$) {
			return true;
		} else {
			return false;
		}
	});
var $elm$core$Set$member = F2(
	function (key, _v0) {
		var dict = _v0;
		return A2($elm$core$Dict$member, key, dict);
	});
var $author$project$Domain$Engine$hasNegativeFlag = F2(
	function (state, heroineId) {
		var _v0 = A2($elm$core$Dict$get, heroineId, state.U);
		if (_v0.$ === 1) {
			return false;
		} else {
			var heroine = _v0.a;
			return A2(
				$elm$core$List$any,
				function (flag) {
					return A2($elm$core$Set$member, flag, state.o.ct);
				},
				heroine.aU);
		}
	});
var $elm$core$List$isEmpty = function (xs) {
	if (!xs.b) {
		return true;
	} else {
		return false;
	}
};
var $elm$core$Maybe$withDefault = F2(
	function (_default, maybe) {
		if (!maybe.$) {
			var value = maybe.a;
			return value;
		} else {
			return _default;
		}
	});
var $author$project$Domain$Engine$itemCount = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			0,
			A2($elm$core$Dict$get, itemId, state.o.bC));
	});
var $author$project$Domain$Engine$meetsStats = F2(
	function (current, required) {
		return (_Utils_cmp(current.aN, required.aN) > -1) && ((_Utils_cmp(current.aY, required.aY) > -1) && (_Utils_cmp(current.aJ, required.aJ) > -1));
	});
var $author$project$Domain$Types$prereqsOf = function (ev) {
	if (!ev.$) {
		var p = ev.a;
		return p.bO;
	} else {
		var a = ev.a;
		return a.bO;
	}
};
var $author$project$Domain$Types$statusOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).aE;
};
var $author$project$Domain$Engine$evaluatePrerequisites = F2(
	function (state, ev) {
		var windowOk = function () {
			if (!ev.$) {
				var p = ev.a;
				var minDayOk = function () {
					var _v6 = p.P.bG;
					if (_v6.$ === 1) {
						return true;
					} else {
						var d = _v6.a;
						return _Utils_cmp(state.ab.ad, d) > -1;
					}
				}();
				var maxDayOk = function () {
					var _v5 = p.P.ag;
					if (_v5.$ === 1) {
						return true;
					} else {
						var d = _v5.a;
						return _Utils_cmp(state.ab.ad, d) < 1;
					}
				}();
				return minDayOk && maxDayOk;
			} else {
				return true;
			}
		}();
		var pre = $author$project$Domain$Types$prereqsOf(ev);
		var statsOk = A2($author$project$Domain$Engine$meetsStats, state.o.Y, pre.a$);
		var itemsOk = A2(
			$elm$core$List$all,
			function (id) {
				return A2($author$project$Domain$Engine$itemCount, state, id) > 0;
			},
			pre.cH);
		var flagsOk = A2(
			$elm$core$List$all,
			function (f) {
				return A2($elm$core$Set$member, f, state.o.ct);
			},
			pre.cF);
		var eventsOk = A2(
			$elm$core$List$all,
			function (id) {
				var _v3 = A2($elm$core$Dict$get, id, state.T);
				if (!_v3.$) {
					var target = _v3.a;
					return $author$project$Domain$Types$statusOf(target) === 2;
				} else {
					return false;
				}
			},
			pre.cp);
		var base = $author$project$Domain$Types$baseOf(ev);
		var heroine = A2($elm$core$Dict$get, base.w, state.U);
		var finalEventOk = function () {
			if (heroine.$ === 1) {
				return true;
			} else {
				var h = heroine.a;
				return _Utils_eq(base.j, h.cs) ? (!A2($author$project$Domain$Engine$hasNegativeFlag, state, h.j)) : true;
			}
		}();
		var intelOk = function () {
			if (heroine.$ === 1) {
				return $elm$core$List$isEmpty(pre.cG);
			} else {
				var h = heroine.a;
				return A2(
					$elm$core$List$all,
					function (id) {
						return A2($elm$core$Set$member, id, h.b7);
					},
					pre.cG);
			}
		}();
		var trustOk = function () {
			var _v0 = _Utils_Tuple2(heroine, pre.cB);
			if ((!_v0.a.$) && (!_v0.b.$)) {
				var h = _v0.a.a;
				var minTrust = _v0.b.a;
				return _Utils_cmp(h.A, minTrust) > -1;
			} else {
				return true;
			}
		}();
		var hiddenOk = base.cv ? A2(
			$elm$core$List$any,
			function (f) {
				return A2($elm$core$Set$member, f, state.o.ct);
			},
			pre.cF) : true;
		return hiddenOk && (finalEventOk && (trustOk && (intelOk && (statsOk && (itemsOk && (flagsOk && (eventsOk && windowOk)))))));
	});
var $elm$core$Dict$map = F2(
	function (func, dict) {
		if (dict.$ === -2) {
			return $elm$core$Dict$RBEmpty_elm_builtin;
		} else {
			var color = dict.a;
			var key = dict.b;
			var value = dict.c;
			var left = dict.d;
			var right = dict.e;
			return A5(
				$elm$core$Dict$RBNode_elm_builtin,
				color,
				key,
				A2(func, key, value),
				A2($elm$core$Dict$map, func, left),
				A2($elm$core$Dict$map, func, right));
		}
	});
var $author$project$Domain$Types$withStatus = F2(
	function (status, ev) {
		var updateBase = function (base) {
			return _Utils_update(
				base,
				{aE: status});
		};
		if (!ev.$) {
			var p = ev.a;
			return $author$project$Domain$Types$PassiveGameEvent(
				_Utils_update(
					p,
					{
						bf: updateBase(p.bf)
					}));
		} else {
			var a = ev.a;
			return $author$project$Domain$Types$ActiveGameEvent(
				_Utils_update(
					a,
					{
						bf: updateBase(a.bf)
					}));
		}
	});
var $author$project$Domain$Engine$reEvaluateEventUnlocks = function (state) {
	return _Utils_update(
		state,
		{
			T: A2(
				$elm$core$Dict$map,
				F2(
					function (_v0, ev) {
						return ((!$author$project$Domain$Types$statusOf(ev)) && A2($author$project$Domain$Engine$evaluatePrerequisites, state, ev)) ? A2($author$project$Domain$Types$withStatus, 1, ev) : ev;
					}),
				state.T)
		});
};
var $elm$core$Basics$modBy = _Basics_modBy;
var $author$project$Domain$Engine$nextSeed = function (seed) {
	return A2($elm$core$Basics$modBy, 2147483647, seed * 48271);
};
var $author$project$Domain$Engine$rollDailyWeatherAndRainChance = F2(
	function (clock, seed) {
		var s1 = $author$project$Domain$Engine$nextSeed(seed);
		var s2 = $author$project$Domain$Engine$nextSeed(s1);
		var weather = function () {
			if (A2($elm$core$Basics$modBy, 7, clock.ad) === 3) {
				return 2;
			} else {
				var _v0 = A2($elm$core$Basics$modBy, 3, (s1 / 97) | 0);
				switch (_v0) {
					case 0:
						return 0;
					case 1:
						return 1;
					default:
						return 2;
				}
			}
		}();
		var rainBase = (s2 / 1000) | 0;
		var eveningRainChance = (weather === 2) ? (70 + A2($elm$core$Basics$modBy, 26, rainBase)) : (10 + A2($elm$core$Basics$modBy, 55, rainBase));
		return _Utils_Tuple2(
			_Utils_update(
				clock,
				{aM: eveningRainChance, ao: weather}),
			s2);
	});
var $author$project$Domain$Engine$newGame = function () {
	var base = $author$project$Domain$Data$initialState;
	var _v0 = A2($author$project$Domain$Engine$rollDailyWeatherAndRainChance, base.ab, base.cK);
	var clock = _v0.a;
	var seed = _v0.b;
	return $author$project$Domain$Engine$reEvaluateEventUnlocks(
		_Utils_update(
			base,
			{ab: clock, cK: seed}));
}();
var $elm$core$Platform$Cmd$batch = _Platform_batch;
var $elm$core$Platform$Cmd$none = $elm$core$Platform$Cmd$batch(_List_Nil);
var $author$project$Main$init = F3(
	function (_v0, url, key) {
		return _Utils_Tuple2(
			{
				aQ: key,
				m: $author$project$Main$NormalMode,
				n: $elm$core$Maybe$Nothing,
				c: $author$project$Domain$Engine$newGame,
				t: 0,
				d: $elm$core$Maybe$Just('三週開始：先到商店街買把折疊傘，留意早晨的降雨機率。'),
				bb: url
			},
			$elm$core$Platform$Cmd$none);
	});
var $elm$core$Platform$Sub$batch = _Platform_batch;
var $elm$core$Platform$Sub$none = $elm$core$Platform$Sub$batch(_List_Nil);
var $author$project$Main$subscriptions = function (_v0) {
	return $elm$core$Platform$Sub$none;
};
var $author$project$Main$LocationMode = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$RequireRevokeConfirm = 5;
var $author$project$Domain$Types$ActionSuccess = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Types$StayMap = 0;
var $author$project$Domain$Engine$acknowledgeSettlement = function (state) {
	return _Utils_Tuple2(
		_Utils_update(
			state,
			{cA: $elm$core$Maybe$Nothing}),
		$author$project$Domain$Types$ActionSuccess(
			{s: 0, u: $elm$core$Maybe$Nothing}));
};
var $author$project$Domain$Types$ActionFailure = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$InvalidAction = 6;
var $elm$core$Basics$min = F2(
	function (x, y) {
		return (_Utils_cmp(x, y) < 0) ? x : y;
	});
var $author$project$Domain$Engine$clamp = F3(
	function (low, high, value) {
		return A2(
			$elm$core$Basics$max,
			low,
			A2($elm$core$Basics$min, high, value));
	});
var $author$project$Domain$Engine$itemCountHelper = F2(
	function (itemId, inv) {
		return A2(
			$elm$core$Maybe$withDefault,
			0,
			A2($elm$core$Dict$get, itemId, inv));
	});
var $elm$core$Dict$getMin = function (dict) {
	getMin:
	while (true) {
		if ((dict.$ === -1) && (dict.d.$ === -1)) {
			var left = dict.d;
			var $temp$dict = left;
			dict = $temp$dict;
			continue getMin;
		} else {
			return dict;
		}
	}
};
var $elm$core$Dict$moveRedLeft = function (dict) {
	if (((dict.$ === -1) && (dict.d.$ === -1)) && (dict.e.$ === -1)) {
		if ((dict.e.d.$ === -1) && (!dict.e.d.a)) {
			var clr = dict.a;
			var k = dict.b;
			var v = dict.c;
			var _v1 = dict.d;
			var lClr = _v1.a;
			var lK = _v1.b;
			var lV = _v1.c;
			var lLeft = _v1.d;
			var lRight = _v1.e;
			var _v2 = dict.e;
			var rClr = _v2.a;
			var rK = _v2.b;
			var rV = _v2.c;
			var rLeft = _v2.d;
			var _v3 = rLeft.a;
			var rlK = rLeft.b;
			var rlV = rLeft.c;
			var rlL = rLeft.d;
			var rlR = rLeft.e;
			var rRight = _v2.e;
			return A5(
				$elm$core$Dict$RBNode_elm_builtin,
				0,
				rlK,
				rlV,
				A5(
					$elm$core$Dict$RBNode_elm_builtin,
					1,
					k,
					v,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, lK, lV, lLeft, lRight),
					rlL),
				A5($elm$core$Dict$RBNode_elm_builtin, 1, rK, rV, rlR, rRight));
		} else {
			var clr = dict.a;
			var k = dict.b;
			var v = dict.c;
			var _v4 = dict.d;
			var lClr = _v4.a;
			var lK = _v4.b;
			var lV = _v4.c;
			var lLeft = _v4.d;
			var lRight = _v4.e;
			var _v5 = dict.e;
			var rClr = _v5.a;
			var rK = _v5.b;
			var rV = _v5.c;
			var rLeft = _v5.d;
			var rRight = _v5.e;
			if (clr === 1) {
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					1,
					k,
					v,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, lK, lV, lLeft, lRight),
					A5($elm$core$Dict$RBNode_elm_builtin, 0, rK, rV, rLeft, rRight));
			} else {
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					1,
					k,
					v,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, lK, lV, lLeft, lRight),
					A5($elm$core$Dict$RBNode_elm_builtin, 0, rK, rV, rLeft, rRight));
			}
		}
	} else {
		return dict;
	}
};
var $elm$core$Dict$moveRedRight = function (dict) {
	if (((dict.$ === -1) && (dict.d.$ === -1)) && (dict.e.$ === -1)) {
		if ((dict.d.d.$ === -1) && (!dict.d.d.a)) {
			var clr = dict.a;
			var k = dict.b;
			var v = dict.c;
			var _v1 = dict.d;
			var lClr = _v1.a;
			var lK = _v1.b;
			var lV = _v1.c;
			var _v2 = _v1.d;
			var _v3 = _v2.a;
			var llK = _v2.b;
			var llV = _v2.c;
			var llLeft = _v2.d;
			var llRight = _v2.e;
			var lRight = _v1.e;
			var _v4 = dict.e;
			var rClr = _v4.a;
			var rK = _v4.b;
			var rV = _v4.c;
			var rLeft = _v4.d;
			var rRight = _v4.e;
			return A5(
				$elm$core$Dict$RBNode_elm_builtin,
				0,
				lK,
				lV,
				A5($elm$core$Dict$RBNode_elm_builtin, 1, llK, llV, llLeft, llRight),
				A5(
					$elm$core$Dict$RBNode_elm_builtin,
					1,
					k,
					v,
					lRight,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, rK, rV, rLeft, rRight)));
		} else {
			var clr = dict.a;
			var k = dict.b;
			var v = dict.c;
			var _v5 = dict.d;
			var lClr = _v5.a;
			var lK = _v5.b;
			var lV = _v5.c;
			var lLeft = _v5.d;
			var lRight = _v5.e;
			var _v6 = dict.e;
			var rClr = _v6.a;
			var rK = _v6.b;
			var rV = _v6.c;
			var rLeft = _v6.d;
			var rRight = _v6.e;
			if (clr === 1) {
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					1,
					k,
					v,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, lK, lV, lLeft, lRight),
					A5($elm$core$Dict$RBNode_elm_builtin, 0, rK, rV, rLeft, rRight));
			} else {
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					1,
					k,
					v,
					A5($elm$core$Dict$RBNode_elm_builtin, 0, lK, lV, lLeft, lRight),
					A5($elm$core$Dict$RBNode_elm_builtin, 0, rK, rV, rLeft, rRight));
			}
		}
	} else {
		return dict;
	}
};
var $elm$core$Dict$removeHelpPrepEQGT = F7(
	function (targetKey, dict, color, key, value, left, right) {
		if ((left.$ === -1) && (!left.a)) {
			var _v1 = left.a;
			var lK = left.b;
			var lV = left.c;
			var lLeft = left.d;
			var lRight = left.e;
			return A5(
				$elm$core$Dict$RBNode_elm_builtin,
				color,
				lK,
				lV,
				lLeft,
				A5($elm$core$Dict$RBNode_elm_builtin, 0, key, value, lRight, right));
		} else {
			_v2$2:
			while (true) {
				if ((right.$ === -1) && (right.a === 1)) {
					if (right.d.$ === -1) {
						if (right.d.a === 1) {
							var _v3 = right.a;
							var _v4 = right.d;
							var _v5 = _v4.a;
							return $elm$core$Dict$moveRedRight(dict);
						} else {
							break _v2$2;
						}
					} else {
						var _v6 = right.a;
						var _v7 = right.d;
						return $elm$core$Dict$moveRedRight(dict);
					}
				} else {
					break _v2$2;
				}
			}
			return dict;
		}
	});
var $elm$core$Dict$removeMin = function (dict) {
	if ((dict.$ === -1) && (dict.d.$ === -1)) {
		var color = dict.a;
		var key = dict.b;
		var value = dict.c;
		var left = dict.d;
		var lColor = left.a;
		var lLeft = left.d;
		var right = dict.e;
		if (lColor === 1) {
			if ((lLeft.$ === -1) && (!lLeft.a)) {
				var _v3 = lLeft.a;
				return A5(
					$elm$core$Dict$RBNode_elm_builtin,
					color,
					key,
					value,
					$elm$core$Dict$removeMin(left),
					right);
			} else {
				var _v4 = $elm$core$Dict$moveRedLeft(dict);
				if (_v4.$ === -1) {
					var nColor = _v4.a;
					var nKey = _v4.b;
					var nValue = _v4.c;
					var nLeft = _v4.d;
					var nRight = _v4.e;
					return A5(
						$elm$core$Dict$balance,
						nColor,
						nKey,
						nValue,
						$elm$core$Dict$removeMin(nLeft),
						nRight);
				} else {
					return $elm$core$Dict$RBEmpty_elm_builtin;
				}
			}
		} else {
			return A5(
				$elm$core$Dict$RBNode_elm_builtin,
				color,
				key,
				value,
				$elm$core$Dict$removeMin(left),
				right);
		}
	} else {
		return $elm$core$Dict$RBEmpty_elm_builtin;
	}
};
var $elm$core$Dict$removeHelp = F2(
	function (targetKey, dict) {
		if (dict.$ === -2) {
			return $elm$core$Dict$RBEmpty_elm_builtin;
		} else {
			var color = dict.a;
			var key = dict.b;
			var value = dict.c;
			var left = dict.d;
			var right = dict.e;
			if (_Utils_cmp(targetKey, key) < 0) {
				if ((left.$ === -1) && (left.a === 1)) {
					var _v4 = left.a;
					var lLeft = left.d;
					if ((lLeft.$ === -1) && (!lLeft.a)) {
						var _v6 = lLeft.a;
						return A5(
							$elm$core$Dict$RBNode_elm_builtin,
							color,
							key,
							value,
							A2($elm$core$Dict$removeHelp, targetKey, left),
							right);
					} else {
						var _v7 = $elm$core$Dict$moveRedLeft(dict);
						if (_v7.$ === -1) {
							var nColor = _v7.a;
							var nKey = _v7.b;
							var nValue = _v7.c;
							var nLeft = _v7.d;
							var nRight = _v7.e;
							return A5(
								$elm$core$Dict$balance,
								nColor,
								nKey,
								nValue,
								A2($elm$core$Dict$removeHelp, targetKey, nLeft),
								nRight);
						} else {
							return $elm$core$Dict$RBEmpty_elm_builtin;
						}
					}
				} else {
					return A5(
						$elm$core$Dict$RBNode_elm_builtin,
						color,
						key,
						value,
						A2($elm$core$Dict$removeHelp, targetKey, left),
						right);
				}
			} else {
				return A2(
					$elm$core$Dict$removeHelpEQGT,
					targetKey,
					A7($elm$core$Dict$removeHelpPrepEQGT, targetKey, dict, color, key, value, left, right));
			}
		}
	});
var $elm$core$Dict$removeHelpEQGT = F2(
	function (targetKey, dict) {
		if (dict.$ === -1) {
			var color = dict.a;
			var key = dict.b;
			var value = dict.c;
			var left = dict.d;
			var right = dict.e;
			if (_Utils_eq(targetKey, key)) {
				var _v1 = $elm$core$Dict$getMin(right);
				if (_v1.$ === -1) {
					var minKey = _v1.b;
					var minValue = _v1.c;
					return A5(
						$elm$core$Dict$balance,
						color,
						minKey,
						minValue,
						left,
						$elm$core$Dict$removeMin(right));
				} else {
					return $elm$core$Dict$RBEmpty_elm_builtin;
				}
			} else {
				return A5(
					$elm$core$Dict$balance,
					color,
					key,
					value,
					left,
					A2($elm$core$Dict$removeHelp, targetKey, right));
			}
		} else {
			return $elm$core$Dict$RBEmpty_elm_builtin;
		}
	});
var $elm$core$Dict$remove = F2(
	function (key, dict) {
		var _v0 = A2($elm$core$Dict$removeHelp, key, dict);
		if ((_v0.$ === -1) && (!_v0.a)) {
			var _v1 = _v0.a;
			var k = _v0.b;
			var v = _v0.c;
			var l = _v0.d;
			var r = _v0.e;
			return A5($elm$core$Dict$RBNode_elm_builtin, 1, k, v, l, r);
		} else {
			var x = _v0;
			return x;
		}
	});
var $author$project$Domain$Engine$addItem = F3(
	function (itemId, delta, inv) {
		var next = A2(
			$elm$core$Basics$max,
			0,
			A2($author$project$Domain$Engine$itemCountHelper, itemId, inv) + delta);
		return (!next) ? A2($elm$core$Dict$remove, itemId, inv) : A3($elm$core$Dict$insert, itemId, next, inv);
	});
var $author$project$Domain$Engine$consumeItem = F2(
	function (itemId, inv) {
		return A3($author$project$Domain$Engine$addItem, itemId, -1, inv);
	});
var $elm$core$Set$insert = F2(
	function (key, _v0) {
		var dict = _v0;
		return A3($elm$core$Dict$insert, key, 0, dict);
	});
var $elm$core$Maybe$map = F2(
	function (f, maybe) {
		if (!maybe.$) {
			var value = maybe.a;
			return $elm$core$Maybe$Just(
				f(value));
		} else {
			return $elm$core$Maybe$Nothing;
		}
	});
var $elm$core$Set$remove = F2(
	function (key, _v0) {
		var dict = _v0;
		return A2($elm$core$Dict$remove, key, dict);
	});
var $elm$core$Dict$update = F3(
	function (targetKey, alter, dictionary) {
		var _v0 = alter(
			A2($elm$core$Dict$get, targetKey, dictionary));
		if (!_v0.$) {
			var value = _v0.a;
			return A3($elm$core$Dict$insert, targetKey, value, dictionary);
		} else {
			return A2($elm$core$Dict$remove, targetKey, dictionary);
		}
	});
var $author$project$Domain$Engine$applyEffects = F3(
	function (state, heroineId, effects) {
		var updatedHeroines = A3(
			$elm$core$Dict$update,
			heroineId,
			function (maybeHeroine) {
				return A2(
					$elm$core$Maybe$map,
					function (h) {
						return _Utils_update(
							h,
							{
								A: A2($elm$core$Basics$max, 0, h.A + effects.a9),
								b7: A3($elm$core$List$foldl, $elm$core$Set$insert, h.b7, effects.B)
							});
					},
					maybeHeroine);
			},
			state.U);
		var player = state.o;
		var updatedPlayer = _Utils_update(
			player,
			{
				ct: function (s) {
					return A3($elm$core$List$foldl, $elm$core$Set$remove, s, effects.bl);
				}(
					A3($elm$core$List$foldl, $elm$core$Set$insert, player.ct, effects.F)),
				bC: A3($elm$core$List$foldl, $author$project$Domain$Engine$consumeItem, player.bC, effects.at),
				X: A3($author$project$Domain$Engine$clamp, 0, player.ah, player.X + effects.J)
			});
		var updatedStats = {aJ: player.Y.aJ + effects.a7.aJ, aN: player.Y.aN + effects.a7.aN, aY: player.Y.aY + effects.a7.aY};
		return _Utils_update(
			state,
			{
				U: updatedHeroines,
				o: _Utils_update(
					updatedPlayer,
					{Y: updatedStats})
			});
	});
var $author$project$Domain$Types$emptySettlement = function (title) {
	return {aK: _List_Nil, S: title, a0: _List_Nil, J: 0, a9: 0, ba: _List_Nil};
};
var $elm$core$List$maybeCons = F3(
	function (f, mx, xs) {
		var _v0 = f(mx);
		if (!_v0.$) {
			var x = _v0.a;
			return A2($elm$core$List$cons, x, xs);
		} else {
			return xs;
		}
	});
var $elm$core$List$filterMap = F2(
	function (f, xs) {
		return A3(
			$elm$core$List$foldr,
			$elm$core$List$maybeCons(f),
			_List_Nil,
			xs);
	});
var $author$project$Domain$Types$heroineIdOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).w;
};
var $author$project$Domain$Engine$applyEffectsAndRecordBuffer = F3(
	function (state, ev, effects) {
		var _v0 = state.cf;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				A3(
					$author$project$Domain$Engine$applyEffects,
					state,
					$author$project$Domain$Types$heroineIdOf(ev),
					effects),
				$author$project$Domain$Types$emptySettlement(
					$author$project$Domain$Types$baseOf(ev).z));
		} else {
			var session = _v0.a;
			var updatedState = A3(
				$author$project$Domain$Engine$applyEffects,
				state,
				$author$project$Domain$Types$heroineIdOf(ev),
				effects);
			var newIntelSummaries = A2(
				$elm$core$List$filterMap,
				function (id) {
					var _v1 = A2($elm$core$Dict$get, id, updatedState.bB);
					if (!_v1.$) {
						var intel = _v1.a;
						return $elm$core$Maybe$Just(intel.aF);
					} else {
						return $elm$core$Maybe$Nothing;
					}
				},
				effects.B);
			var buffer = session.aC;
			var updatedBuffer = _Utils_update(
				buffer,
				{
					aK: _Utils_ap(buffer.aK, effects.at),
					J: buffer.J + effects.J,
					a9: buffer.a9 + effects.a9,
					ba: _Utils_ap(buffer.ba, newIntelSummaries)
				});
			return _Utils_Tuple2(
				_Utils_update(
					updatedState,
					{
						cf: $elm$core$Maybe$Just(
							_Utils_update(
								session,
								{aC: updatedBuffer}))
					}),
				updatedBuffer);
		}
	});
var $elm$core$List$filter = F2(
	function (isGood, list) {
		return A3(
			$elm$core$List$foldr,
			F2(
				function (x, xs) {
					return isGood(x) ? A2($elm$core$List$cons, x, xs) : xs;
				}),
			_List_Nil,
			list);
	});
var $elm$core$List$head = function (list) {
	if (list.b) {
		var x = list.a;
		var xs = list.b;
		return $elm$core$Maybe$Just(x);
	} else {
		return $elm$core$Maybe$Nothing;
	}
};
var $author$project$Domain$Engine$nodeIdOf = function (node) {
	switch (node.$) {
		case 0:
			var r = node.a;
			return r.j;
		case 1:
			var r = node.a;
			return r.j;
		default:
			var r = node.a;
			return r.j;
	}
};
var $author$project$Domain$Engine$findNode = F2(
	function (ev, nodeId) {
		return $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (n) {
					return _Utils_eq(
						$author$project$Domain$Engine$nodeIdOf(n),
						nodeId);
				},
				$author$project$Domain$Types$baseOf(ev).b_));
	});
var $author$project$Domain$Types$EnterDialogue = 1;
var $author$project$Domain$Types$Revoked = 4;
var $author$project$Domain$Types$ShowEnding = 3;
var $author$project$Domain$Types$ShowSettlement = 2;
var $author$project$Domain$Engine$checkIsHoliday = function (day) {
	return A2($elm$core$Basics$modBy, 7, day - 1) >= 5;
};
var $author$project$Domain$Types$FinalChoice = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$FriendBittersweet = function (a) {
	return {$: 3, a: a};
};
var $author$project$Domain$Types$Romance = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Types$ShurabaSpecial = function (a) {
	return {$: 2, a: a};
};
var $author$project$Domain$Types$Charm = 2;
var $author$project$Domain$Types$Intelligence = 0;
var $author$project$Domain$Types$Physique = 1;
var $author$project$Domain$Types$SoloGrowth = function (a) {
	return {$: 4, a: a};
};
var $author$project$Domain$Types$SoloPlain = {$: 5};
var $elm$core$Tuple$second = function (_v0) {
	var y = _v0.b;
	return y;
};
var $author$project$Domain$Engine$evaluateSoloEnding = function (player) {
	var stats = player.Y;
	var pairs = _List_fromArray(
		[
			_Utils_Tuple2(0, stats.aN),
			_Utils_Tuple2(1, stats.aY),
			_Utils_Tuple2(2, stats.aJ)
		]);
	var best = A3(
		$elm$core$List$foldl,
		F2(
			function (_v0, _v1) {
				var key = _v0.a;
				var value = _v0.b;
				var bestKey = _v1.a;
				var bestValue = _v1.b;
				return (_Utils_cmp(value, bestValue) > 0) ? _Utils_Tuple2(
					$elm$core$Maybe$Just(key),
					value) : _Utils_Tuple2(bestKey, bestValue);
			}),
		_Utils_Tuple2($elm$core$Maybe$Nothing, 0),
		pairs);
	return ((best.b >= 30) || (player.aA >= 10000)) ? $author$project$Domain$Types$SoloGrowth(best.a) : $author$project$Domain$Types$SoloPlain;
};
var $author$project$Domain$Engine$hasExclusiveCommitmentConflict = F2(
	function (state, candidates) {
		var exclusiveFlags = A2(
			$elm$core$List$filterMap,
			function (h) {
				var flag = 'FLAG_EXCLUSIVE_' + h.j;
				return A2($elm$core$Set$member, flag, state.o.ct) ? $elm$core$Maybe$Just(flag) : $elm$core$Maybe$Nothing;
			},
			candidates);
		return $elm$core$List$length(exclusiveFlags) >= 2;
	});
var $elm$core$List$sortBy = _List_sortBy;
var $elm$core$Dict$values = function (dict) {
	return A3(
		$elm$core$Dict$foldr,
		F3(
			function (key, value, valueList) {
				return A2($elm$core$List$cons, value, valueList);
			}),
		_List_Nil,
		dict);
};
var $author$project$Domain$Engine$evaluateEnding = function (state) {
	var isCompleted = function (id) {
		var _v2 = A2($elm$core$Dict$get, id, state.T);
		if (_v2.$ === 1) {
			return false;
		} else {
			var ev = _v2.a;
			return $author$project$Domain$Types$statusOf(ev) === 2;
		}
	};
	var classify = function (heroine) {
		return (isCompleted(heroine.cs) && ((heroine.A >= 80) && (!A2($author$project$Domain$Engine$hasNegativeFlag, state, heroine.j)))) ? _Utils_Tuple2(
			$elm$core$Maybe$Just(heroine),
			$elm$core$Maybe$Nothing) : ((isCompleted(heroine.cx) && (heroine.A >= 45)) ? _Utils_Tuple2(
			$elm$core$Maybe$Nothing,
			$elm$core$Maybe$Just(heroine)) : _Utils_Tuple2($elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing));
	};
	var results = A2(
		$elm$core$List$map,
		classify,
		$elm$core$Dict$values(state.U));
	var friendCandidates = A2(
		$elm$core$List$sortBy,
		function (h) {
			return -h.A;
		},
		A2($elm$core$List$filterMap, $elm$core$Tuple$second, results));
	var romanceCandidates = A2($elm$core$List$filterMap, $elm$core$Tuple$first, results);
	if ($elm$core$List$length(romanceCandidates) >= 2) {
		return A2($author$project$Domain$Engine$hasExclusiveCommitmentConflict, state, romanceCandidates) ? $author$project$Domain$Types$ShurabaSpecial(
			A2(
				$elm$core$List$map,
				function ($) {
					return $.j;
				},
				romanceCandidates)) : $author$project$Domain$Types$FinalChoice(
			A2(
				$elm$core$List$map,
				function ($) {
					return $.j;
				},
				romanceCandidates));
	} else {
		if (romanceCandidates.b && (!romanceCandidates.b.b)) {
			var single = romanceCandidates.a;
			return $author$project$Domain$Types$Romance(single.j);
		} else {
			if (friendCandidates.b) {
				var first = friendCandidates.a;
				return $author$project$Domain$Types$FriendBittersweet(first.j);
			} else {
				return $author$project$Domain$Engine$evaluateSoloEnding(state.o);
			}
		}
	}
};
var $author$project$Domain$Types$Expired = 3;
var $author$project$Domain$Engine$expirePassiveEvents = function (state) {
	return _Utils_update(
		state,
		{
			T: A2(
				$elm$core$Dict$map,
				F2(
					function (_v0, ev) {
						if (!ev.$) {
							var p = ev.a;
							var isOpen = (!p.bf.aE) || (p.bf.aE === 1);
							var expired = function () {
								var _v2 = p.P.ag;
								if (!_v2.$) {
									var maxDay = _v2.a;
									return _Utils_cmp(state.ab.ad, maxDay) > 0;
								} else {
									return false;
								}
							}();
							return (isOpen && expired) ? A2($author$project$Domain$Types$withStatus, 3, ev) : ev;
						} else {
							return ev;
						}
					}),
				state.T)
		});
};
var $author$project$Domain$Engine$totalStats = function (stats) {
	return (stats.aN + stats.aY) + stats.aJ;
};
var $author$project$Domain$Engine$unlockFocusSlots = function (state) {
	var score = $author$project$Domain$Engine$totalStats(state.o.Y);
	var focus = state.bv;
	var needSecond = (focus.aR < 2) && ((state.ab.ad >= 9) || (score >= 20));
	var withSecond = needSecond ? _Utils_update(
		focus,
		{
			aR: 2,
			a4: _Utils_ap(
				focus.a4,
				_List_fromArray(
					[
						{au: 0, w: $elm$core$Maybe$Nothing, a3: 1}
					]))
		}) : focus;
	var needThird = (withSecond.aR < 3) && ((state.ab.ad >= 15) || (score >= 35));
	var withThird = needThird ? _Utils_update(
		withSecond,
		{
			aR: 3,
			a4: _Utils_ap(
				withSecond.a4,
				_List_fromArray(
					[
						{au: 0, w: $elm$core$Maybe$Nothing, a3: 2}
					]))
		}) : withSecond;
	return _Utils_update(
		state,
		{bv: withThird});
};
var $author$project$Domain$Engine$advanceTimeSlot = function (state) {
	var clock = state.ab;
	if (_Utils_eq(clock.ad, clock.ag) && (clock.aj === 3)) {
		return _Utils_Tuple2(
			_Utils_update(
				state,
				{
					co: $elm$core$Maybe$Just(
						$author$project$Domain$Engine$evaluateEnding(state))
				}),
			3);
	} else {
		var slots = A2(
			$elm$core$List$map,
			function (s) {
				return _Utils_update(
					s,
					{
						au: A2($elm$core$Basics$max, 0, s.au - 1)
					});
			},
			state.bv.a4);
		var prevSlot = clock.aj;
		var nextSlot = function () {
			switch (prevSlot) {
				case 0:
					return 1;
				case 1:
					return 2;
				case 2:
					return 3;
				default:
					return 0;
			}
		}();
		var focus = state.bv;
		var crossedDay = prevSlot === 3;
		var dailySupplyUses = crossedDay ? $elm$core$Dict$empty : state.bo;
		var player = function () {
			if (crossedDay) {
				var p = state.o;
				return _Utils_update(
					p,
					{
						X: A3($author$project$Domain$Engine$clamp, 0, p.ah, p.X + 65)
					});
			} else {
				return state.o;
			}
		}();
		var _v0 = function () {
			if (crossedDay) {
				var nextDay = clock.ad + 1;
				var baseClock = _Utils_update(
					clock,
					{
						ad: nextDay,
						aO: $author$project$Domain$Engine$checkIsHoliday(nextDay),
						aj: 0
					});
				return A2($author$project$Domain$Engine$rollDailyWeatherAndRainChance, baseClock, state.cK);
			} else {
				return _Utils_Tuple2(
					_Utils_update(
						clock,
						{aj: nextSlot}),
					state.cK);
			}
		}();
		var newClock = _v0.a;
		var newSeed = _v0.b;
		var s1 = _Utils_update(
			state,
			{
				ab: newClock,
				bo: dailySupplyUses,
				bv: _Utils_update(
					focus,
					{a4: slots}),
				o: player,
				cK: newSeed
			});
		var s2 = $author$project$Domain$Engine$expirePassiveEvents(s1);
		var s3 = $author$project$Domain$Engine$unlockFocusSlots(s2);
		return _Utils_Tuple2(
			$author$project$Domain$Engine$reEvaluateEventUnlocks(s3),
			0);
	}
};
var $author$project$Domain$Engine$finishEvent = F2(
	function (state, ev) {
		var _v0 = state.cf;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '對話狀態遺失', b: 6}));
		} else {
			var session = _v0.a;
			var updatedEvents = A3(
				$elm$core$Dict$insert,
				$author$project$Domain$Types$eventIdOf(ev),
				A2($author$project$Domain$Types$withStatus, 2, ev),
				state.T);
			var buffer = session.aC;
			var _v1 = function () {
				if (!ev.$) {
					var p = ev.a;
					var step = F2(
						function (activeId, _v4) {
							var eventsDict = _v4.a;
							var titles = _v4.b;
							var _v3 = A2($elm$core$Dict$get, activeId, eventsDict);
							if (!_v3.$) {
								var target = _v3.a;
								return ((!$author$project$Domain$Types$statusOf(target)) || ($author$project$Domain$Types$statusOf(target) === 1)) ? _Utils_Tuple2(
									A3(
										$elm$core$Dict$insert,
										activeId,
										A2($author$project$Domain$Types$withStatus, 4, target),
										eventsDict),
									_Utils_ap(
										titles,
										_List_fromArray(
											[
												$author$project$Domain$Types$baseOf(target).z
											]))) : _Utils_Tuple2(eventsDict, titles);
							} else {
								return _Utils_Tuple2(eventsDict, titles);
							}
						});
					return A3(
						$elm$core$List$foldl,
						step,
						_Utils_Tuple2(updatedEvents, _List_Nil),
						p.cJ);
				} else {
					return _Utils_Tuple2(updatedEvents, _List_Nil);
				}
			}();
			var finalEvents = _v1.a;
			var revokedTitles = _v1.b;
			var finalBuffer = _Utils_update(
				buffer,
				{a0: revokedTitles});
			var s1 = _Utils_update(
				state,
				{
					cf: $elm$core$Maybe$Nothing,
					T: finalEvents,
					cA: $elm$core$Maybe$Just(finalBuffer)
				});
			var _v5 = $author$project$Domain$Engine$advanceTimeSlot(s1);
			var s2 = _v5.a;
			var postTickScreen = _v5.b;
			return _Utils_Tuple2(
				s2,
				$author$project$Domain$Types$ActionSuccess(
					{
						s: (postTickScreen === 3) ? 3 : 2,
						u: $elm$core$Maybe$Nothing
					}));
		}
	});
var $author$project$Domain$Engine$resolveNextNonBranchNode = F3(
	function (state, ev, rawNext) {
		var trust = function () {
			var _v3 = A2(
				$elm$core$Dict$get,
				$author$project$Domain$Types$heroineIdOf(ev),
				state.U);
			if (_v3.$ === 1) {
				return 0;
			} else {
				var h = _v3.a;
				return h.A;
			}
		}();
		var step = F2(
			function (id, depth) {
				step:
				while (true) {
					if (depth > 30) {
						return $elm$core$Maybe$Nothing;
					} else {
						var _v0 = A2($author$project$Domain$Engine$findNode, ev, id);
						if (!_v0.$) {
							if (_v0.a.$ === 2) {
								var b = _v0.a.a;
								var trustOk = function () {
									var _v1 = b.cB;
									if (_v1.$ === 1) {
										return true;
									} else {
										var minTrust = _v1.a;
										return _Utils_cmp(trust, minTrust) > -1;
									}
								}();
								var flagsOk = A2(
									$elm$core$List$all,
									function (f) {
										return A2($elm$core$Set$member, f, state.o.ct);
									},
									b.cF);
								var $temp$id = (flagsOk && trustOk) ? b.cO : b.cr,
									$temp$depth = depth + 1;
								id = $temp$id;
								depth = $temp$depth;
								continue step;
							} else {
								return $elm$core$Maybe$Just(id);
							}
						} else {
							return $elm$core$Maybe$Nothing;
						}
					}
				}
			});
		if (rawNext.$ === 1) {
			return $elm$core$Maybe$Nothing;
		} else {
			var id = rawNext.a;
			return A2(step, id, 0);
		}
	});
var $author$project$Domain$Engine$moveToNodeOrFinish = F3(
	function (state, ev, rawNext) {
		var _v0 = A3($author$project$Domain$Engine$resolveNextNonBranchNode, state, ev, rawNext);
		if (!_v0.$) {
			var nodeId = _v0.a;
			var _v1 = state.cf;
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '對話狀態遺失', b: 6}));
			} else {
				var session = _v1.a;
				var session1 = _Utils_update(
					session,
					{cl: nodeId});
				var state1 = _Utils_update(
					state,
					{
						cf: $elm$core$Maybe$Just(session1)
					});
				var _v2 = A2($author$project$Domain$Engine$findNode, ev, nodeId);
				if ((!_v2.$) && (!_v2.a.$)) {
					var lineNode = _v2.a.a;
					var _v3 = lineNode.av;
					if (_v3.$ === 1) {
						return _Utils_Tuple2(
							state1,
							$author$project$Domain$Types$ActionSuccess(
								{s: 1, u: $elm$core$Maybe$Nothing}));
					} else {
						var effects = _v3.a;
						var _v4 = A3($author$project$Domain$Engine$applyEffectsAndRecordBuffer, state1, ev, effects);
						var state2 = _v4.a;
						return _Utils_Tuple2(
							state2,
							$author$project$Domain$Types$ActionSuccess(
								{s: 1, u: $elm$core$Maybe$Nothing}));
					}
				} else {
					return _Utils_Tuple2(
						state1,
						$author$project$Domain$Types$ActionSuccess(
							{s: 1, u: $elm$core$Maybe$Nothing}));
				}
			}
		} else {
			return A2($author$project$Domain$Engine$finishEvent, state, ev);
		}
	});
var $author$project$Domain$Engine$advanceDialogue = function (state) {
	var _v0 = state.cf;
	if (_v0.$ === 1) {
		return _Utils_Tuple2(
			state,
			$author$project$Domain$Types$ActionFailure(
				{a: '目前沒有進行中的對話', b: 6}));
	} else {
		var session = _v0.a;
		var _v1 = A2($elm$core$Dict$get, session.v, state.T);
		if (_v1.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '事件不存在', b: 6}));
		} else {
			var ev = _v1.a;
			var _v2 = A2($author$project$Domain$Engine$findNode, ev, session.cl);
			if ((!_v2.$) && (!_v2.a.$)) {
				var lineNode = _v2.a.a;
				var stateAfterEffects = function () {
					var _v3 = lineNode.av;
					if (_v3.$ === 1) {
						return state;
					} else {
						var effects = _v3.a;
						return A3($author$project$Domain$Engine$applyEffectsAndRecordBuffer, state, ev, effects).a;
					}
				}();
				return A3($author$project$Domain$Engine$moveToNodeOrFinish, stateAfterEffects, ev, lineNode.aV);
			} else {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '目前並非台詞節點', b: 6}));
			}
		}
	}
};
var $author$project$Main$DialogueMode = {$: 2};
var $author$project$Main$EndingMode = {$: 4};
var $author$project$Main$SettlementMode = {$: 3};
var $author$project$Main$modeFor = F2(
	function (nextScreen, currentMode) {
		switch (nextScreen) {
			case 0:
				return currentMode;
			case 1:
				return $author$project$Main$DialogueMode;
			case 2:
				return $author$project$Main$SettlementMode;
			default:
				return $author$project$Main$EndingMode;
		}
	});
var $author$project$Main$applyResult = F2(
	function (model, _v0) {
		var newState = _v0.a;
		var result = _v0.b;
		if (!result.$) {
			var nextScreen = result.a.s;
			var toastMessage = result.a.u;
			return _Utils_Tuple2(
				_Utils_update(
					model,
					{
						m: A2($author$project$Main$modeFor, nextScreen, model.m),
						n: $elm$core$Maybe$Nothing,
						c: newState,
						d: toastMessage
					}),
				$elm$core$Platform$Cmd$none);
		} else {
			var reason = result.a.b;
			var message = result.a.a;
			var prompt = (reason === 5) ? model.n : $elm$core$Maybe$Nothing;
			return _Utils_Tuple2(
				_Utils_update(
					model,
					{
						n: prompt,
						d: $elm$core$Maybe$Just(message)
					}),
				$elm$core$Platform$Cmd$none);
		}
	});
var $author$project$Domain$Types$ConditionNotMet = 4;
var $author$project$Domain$Types$InsufficientMoney = 1;
var $author$project$Domain$Engine$buyItem = F3(
	function (state, itemId, quantity) {
		if (quantity <= 0) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '購買數量必須大於 0', b: 6}));
		} else {
			var _v0 = A2($elm$core$Dict$get, state.ck, state.az);
			if (_v0.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '無效的地點', b: 6}));
			} else {
				var location = _v0.a;
				var _v1 = $elm$core$List$head(
					A2(
						$elm$core$List$filter,
						function (i) {
							return _Utils_eq(i.H, itemId);
						},
						location.ai));
				if (_v1.$ === 1) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '此地點沒有販售該物品', b: 4}));
				} else {
					var item = _v1.a;
					var cost = item.aB * quantity;
					if (_Utils_cmp(state.o.aA, cost) < 0) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{
									a: '金錢不足，需要 ¥' + $elm$core$String$fromInt(cost),
									b: 1
								}));
					} else {
						var player = state.o;
						var updatedPlayer = _Utils_update(
							player,
							{
								bC: A3($author$project$Domain$Engine$addItem, itemId, quantity, player.bC),
								aA: player.aA - cost
							});
						var flags = (item.aa === 3) ? A2($elm$core$Set$insert, 'FLAG_GEAR_BOOST', player.ct) : player.ct;
						var updatedPlayer2 = _Utils_update(
							updatedPlayer,
							{ct: flags});
						return _Utils_Tuple2(
							_Utils_update(
								state,
								{o: updatedPlayer2}),
							$author$project$Domain$Types$ActionSuccess(
								{
									s: 0,
									u: $elm$core$Maybe$Just(
										'已購買 ' + (item.e + (' ×' + $elm$core$String$fromInt(quantity))))
								}));
					}
				}
			}
		}
	});
var $author$project$Domain$Engine$enterLocation = F2(
	function (locationId, state) {
		return A2($elm$core$Dict$member, locationId, state.az) ? _Utils_Tuple2(
			_Utils_update(
				state,
				{ck: locationId}),
			$author$project$Domain$Types$ActionSuccess(
				{s: 0, u: $elm$core$Maybe$Nothing})) : _Utils_Tuple2(
			state,
			$author$project$Domain$Types$ActionFailure(
				{a: '無效的地點', b: 6}));
	});
var $author$project$Domain$Types$InsufficientStamina = 0;
var $author$project$Domain$Engine$applyStatRewards = F3(
	function (current, reward, boosted) {
		var factor = boosted ? 2 : 1;
		return {aJ: current.aJ + (reward.aJ * factor), aN: current.aN + (reward.aN * factor), aY: current.aY + (reward.aY * factor)};
	});
var $author$project$Domain$Engine$grantFirstNewIntel = F2(
	function (state, candidates) {
		grantFirstNewIntel:
		while (true) {
			if (!candidates.b) {
				return _Utils_Tuple2(state, $elm$core$Maybe$Nothing);
			} else {
				var first = candidates.a;
				var rest = candidates.b;
				var _v1 = A2($elm$core$Dict$get, first, state.bB);
				if (_v1.$ === 1) {
					var $temp$state = state,
						$temp$candidates = rest;
					state = $temp$state;
					candidates = $temp$candidates;
					continue grantFirstNewIntel;
				} else {
					var intel = _v1.a;
					var _v2 = A2($elm$core$Dict$get, intel.w, state.U);
					if (_v2.$ === 1) {
						var $temp$state = state,
							$temp$candidates = rest;
						state = $temp$state;
						candidates = $temp$candidates;
						continue grantFirstNewIntel;
					} else {
						var heroine = _v2.a;
						if (A2($elm$core$Set$member, first, heroine.b7)) {
							var $temp$state = state,
								$temp$candidates = rest;
							state = $temp$state;
							candidates = $temp$candidates;
							continue grantFirstNewIntel;
						} else {
							var updatedHeroines = A3(
								$elm$core$Dict$insert,
								intel.w,
								_Utils_update(
									heroine,
									{
										b7: A2($elm$core$Set$insert, first, heroine.b7)
									}),
								state.U);
							return _Utils_Tuple2(
								_Utils_update(
									state,
									{U: updatedHeroines}),
								$elm$core$Maybe$Just(intel.aF));
						}
					}
				}
			}
		}
	});
var $author$project$Domain$Engine$executeMapAction = F3(
	function (state, locationId, actionId) {
		var _v0 = A2($elm$core$Dict$get, locationId, state.az);
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '無效的地點', b: 6}));
		} else {
			var location = _v0.a;
			var _v1 = $elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function (a) {
						return _Utils_eq(a.j, actionId);
					},
					location.ch));
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '無效的行動', b: 6}));
			} else {
				var action = _v1.a;
				var player = state.o;
				if ((action.J < 0) && (_Utils_cmp(player.X, -action.J) < 0)) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{
								a: '體力不足，需要 ' + ($elm$core$String$fromInt(-action.J) + ' 點體力'),
								b: 0
							}));
				} else {
					var boosted = A2($elm$core$Set$member, 'FLAG_GEAR_BOOST', player.ct);
					var updatedPlayer = _Utils_update(
						player,
						{
							aA: A2($elm$core$Basics$max, 0, player.aA + action.aT),
							X: A3($author$project$Domain$Engine$clamp, 0, player.ah, player.X + action.J),
							Y: A3($author$project$Domain$Engine$applyStatRewards, player.Y, action.a7, boosted)
						});
					var _v2 = A2(
						$author$project$Domain$Engine$grantFirstNewIntel,
						_Utils_update(
							state,
							{o: updatedPlayer}),
						action.B);
					var withIntel = _v2.a;
					var intelSummary = _v2.b;
					var toast = function () {
						if (!intelSummary.$) {
							var summary = intelSummary.a;
							return '取得情報：' + summary;
						} else {
							return action.V + '完成';
						}
					}();
					var _v3 = (action.aL === 1) ? $author$project$Domain$Engine$advanceTimeSlot(withIntel) : _Utils_Tuple2(withIntel, 0);
					var s1 = _v3.a;
					var nextScreen = _v3.b;
					return _Utils_Tuple2(
						s1,
						$author$project$Domain$Types$ActionSuccess(
							{
								s: nextScreen,
								u: $elm$core$Maybe$Just(toast)
							}));
				}
			}
		}
	});
var $elm$browser$Browser$Navigation$load = _Browser_load;
var $elm$browser$Browser$Navigation$pushUrl = _Browser_pushUrl;
var $author$project$Domain$Engine$canExecuteChoiceCondition = F2(
	function (state, condition) {
		if (condition.$ === 1) {
			return true;
		} else {
			var c = condition.a;
			var statOk = function () {
				var _v2 = c.bH;
				if (_v2.$ === 1) {
					return true;
				} else {
					var required = _v2.a;
					return A2($author$project$Domain$Engine$meetsStats, state.o.Y, required);
				}
			}();
			var itemOk = function () {
				var _v1 = c.bX;
				if (_v1.$ === 1) {
					return true;
				} else {
					var itemId = _v1.a;
					return A2($author$project$Domain$Engine$itemCount, state, itemId) > 0;
				}
			}();
			return itemOk && statOk;
		}
	});
var $author$project$Domain$Data$itemNames = $elm$core$Dict$fromList(
	_List_fromArray(
		[
			_Utils_Tuple2('item_umbrella', '折疊傘'),
			_Utils_Tuple2('item_coffee', '手沖黑咖啡'),
			_Utils_Tuple2('item_drink', '提神飲料'),
			_Utils_Tuple2('item_tape', '運動肌貼'),
			_Utils_Tuple2('item_apology', '道歉點心禮盒'),
			_Utils_Tuple2('item_gear', '高效能學習組'),
			_Utils_Tuple2('item_intel_guide', '情報月刊')
		]));
var $author$project$Domain$Engine$itemNameOf = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			itemId,
			A2($elm$core$Dict$get, itemId, $author$project$Domain$Data$itemNames));
	});
var $author$project$Domain$Engine$choiceLockReason = F2(
	function (state, condition) {
		if (condition.$ === 1) {
			return $elm$core$Maybe$Nothing;
		} else {
			var c = condition.a;
			var statReason = function () {
				var _v3 = c.bH;
				if (!_v3.$) {
					var required = _v3.a;
					return A2($author$project$Domain$Engine$meetsStats, state.o.Y, required) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just('數值不足');
				} else {
					return $elm$core$Maybe$Nothing;
				}
			}();
			var itemReason = function () {
				var _v2 = c.bX;
				if (!_v2.$) {
					var itemId = _v2.a;
					return (A2($author$project$Domain$Engine$itemCount, state, itemId) > 0) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
						'需要：' + A2($author$project$Domain$Engine$itemNameOf, state, itemId));
				} else {
					return $elm$core$Maybe$Nothing;
				}
			}();
			if (!itemReason.$) {
				var reason = itemReason.a;
				return $elm$core$Maybe$Just(reason);
			} else {
				return statReason;
			}
		}
	});
var $elm$core$List$drop = F2(
	function (n, list) {
		drop:
		while (true) {
			if (n <= 0) {
				return list;
			} else {
				if (!list.b) {
					return list;
				} else {
					var x = list.a;
					var xs = list.b;
					var $temp$n = n - 1,
						$temp$list = xs;
					n = $temp$n;
					list = $temp$list;
					continue drop;
				}
			}
		}
	});
var $author$project$Domain$Engine$selectChoice = F2(
	function (state, choiceIndex) {
		var _v0 = state.cf;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '目前沒有進行中的對話', b: 6}));
		} else {
			var session = _v0.a;
			var _v1 = A2($elm$core$Dict$get, session.v, state.T);
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '事件不存在', b: 6}));
			} else {
				var ev = _v1.a;
				var _v2 = A2($author$project$Domain$Engine$findNode, ev, session.cl);
				if ((!_v2.$) && (_v2.a.$ === 1)) {
					var choiceNode = _v2.a.a;
					var _v3 = $elm$core$List$head(
						A2($elm$core$List$drop, choiceIndex, choiceNode.as));
					if (_v3.$ === 1) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{a: '無效的選項', b: 6}));
					} else {
						var option = _v3.a;
						if (!A2($author$project$Domain$Engine$canExecuteChoiceCondition, state, option.bm)) {
							return _Utils_Tuple2(
								state,
								$author$project$Domain$Types$ActionFailure(
									{
										a: A2(
											$elm$core$Maybe$withDefault,
											'條件未達成',
											A2($author$project$Domain$Engine$choiceLockReason, state, option.bm)),
										b: 4
									}));
						} else {
							var stateAfterEffects = function () {
								var _v4 = option.av;
								if (_v4.$ === 1) {
									return state;
								} else {
									var effects = _v4.a;
									return A3($author$project$Domain$Engine$applyEffectsAndRecordBuffer, state, ev, effects).a;
								}
							}();
							return A3($author$project$Domain$Engine$moveToNodeOrFinish, stateAfterEffects, ev, option.cN);
						}
					}
				} else {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '目前並非選項節點', b: 6}));
				}
			}
		}
	});
var $elm$core$Basics$composeR = F3(
	function (f, g, x) {
		return g(
			f(x));
	});
var $elm$core$List$member = F2(
	function (x, xs) {
		return A2(
			$elm$core$List$any,
			function (a) {
				return _Utils_eq(a, x);
			},
			xs);
	});
var $elm$core$Basics$neq = _Utils_notEqual;
var $author$project$Domain$Engine$pendingRevokes = F2(
	function (state, ev) {
		if (!ev.$) {
			var p = ev.a;
			return A2(
				$elm$core$List$filterMap,
				function (id) {
					var _v1 = A2($elm$core$Dict$get, id, state.T);
					if (!_v1.$) {
						var target = _v1.a;
						return ((!$author$project$Domain$Types$statusOf(target)) || ($author$project$Domain$Types$statusOf(target) === 1)) ? $elm$core$Maybe$Just(target) : $elm$core$Maybe$Nothing;
					} else {
						return $elm$core$Maybe$Nothing;
					}
				},
				p.cJ);
		} else {
			return _List_Nil;
		}
	});
var $author$project$Domain$Engine$startEvent = F3(
	function (state, eventId, confirmRevokeWarning) {
		var _v0 = A2($elm$core$Dict$get, eventId, state.T);
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '事件不存在', b: 4}));
		} else {
			var ev = _v0.a;
			if ($author$project$Domain$Types$statusOf(ev) !== 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '事件尚未解鎖或已失效', b: 4}));
			} else {
				if (!A2($author$project$Domain$Engine$evaluatePrerequisites, state, ev)) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '事件前置條件尚未達成', b: 4}));
				} else {
					var windowCheck = function () {
						if (!ev.$) {
							var p = ev.a;
							var tw = p.P;
							var weatherOk = $elm$core$List$isEmpty(tw.aq) || A2($elm$core$List$member, state.ab.ao, tw.aq);
							var slotOk = A2($elm$core$List$member, state.ab.aj, tw.ap);
							var locationOk = _Utils_eq(p.ay, state.ck);
							return slotOk && (weatherOk && locationOk);
						} else {
							return true;
						}
					}();
					var warnings = A2($author$project$Domain$Engine$pendingRevokes, state, ev);
					if (!windowCheck) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{a: '時間、天候或地點不符，無法觸發此事件', b: 4}));
					} else {
						if ((!confirmRevokeWarning) && (!$elm$core$List$isEmpty(warnings))) {
							var titles = A2(
								$elm$core$String$join,
								'、',
								A2(
									$elm$core$List$map,
									A2(
										$elm$core$Basics$composeR,
										$author$project$Domain$Types$baseOf,
										function ($) {
											return $.z;
										}),
									warnings));
							return _Utils_Tuple2(
								state,
								$author$project$Domain$Types$ActionFailure(
									{a: '完成此事件後，將無法再觸發：【' + (titles + '】，確定要繼續嗎？'), b: 5}));
						} else {
							var _v1 = A3(
								$author$project$Domain$Engine$resolveNextNonBranchNode,
								state,
								ev,
								$elm$core$Maybe$Just(
									$author$project$Domain$Types$baseOf(ev).bs));
							if (_v1.$ === 1) {
								return _Utils_Tuple2(
									state,
									$author$project$Domain$Types$ActionFailure(
										{a: '事件對話節點異常', b: 6}));
							} else {
								var startNodeId = _v1.a;
								var session = {
									cl: startNodeId,
									v: eventId,
									aC: $author$project$Domain$Types$emptySettlement(
										$author$project$Domain$Types$baseOf(ev).z)
								};
								return _Utils_Tuple2(
									_Utils_update(
										state,
										{
											cf: $elm$core$Maybe$Just(session)
										}),
									$author$project$Domain$Types$ActionSuccess(
										{s: 1, u: $elm$core$Maybe$Nothing}));
							}
						}
					}
				}
			}
		}
	});
var $author$project$Domain$Types$CooldownActive = 3;
var $author$project$Domain$Engine$switchFocus = F3(
	function (state, slotIndex, targetHeroineId) {
		var slot = $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (s) {
					return _Utils_eq(s.a3, slotIndex);
				},
				state.bv.a4));
		if ((slotIndex < 0) || ((_Utils_cmp(slotIndex, state.bv.aR) > -1) || _Utils_eq(slot, $elm$core$Maybe$Nothing))) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '無效的傾心欄位', b: 4}));
		} else {
			if (!A2($elm$core$Dict$member, targetHeroineId, state.U)) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '無效的傾心對象', b: 4}));
			} else {
				if (_Utils_eq(
					A2(
						$elm$core$Maybe$withDefault,
						$elm$core$Maybe$Nothing,
						A2(
							$elm$core$Maybe$map,
							function ($) {
								return $.w;
							},
							slot)),
					$elm$core$Maybe$Just(targetHeroineId))) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '該欄位已傾心此對象', b: 4}));
				} else {
					if (A2(
						$elm$core$Maybe$withDefault,
						1,
						A2(
							$elm$core$Maybe$map,
							function ($) {
								return $.au;
							},
							slot)) > 0) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{
									a: '距離下次可切換尚餘 ' + ($elm$core$String$fromInt(
										A2(
											$elm$core$Maybe$withDefault,
											0,
											A2(
												$elm$core$Maybe$map,
												function ($) {
													return $.au;
												},
												slot))) + ' 格時間'),
									b: 3
								}));
					} else {
						var updatedSlots = A2(
							$elm$core$List$map,
							function (s) {
								return _Utils_eq(s.a3, slotIndex) ? _Utils_update(
									s,
									{
										au: 6,
										w: $elm$core$Maybe$Just(targetHeroineId)
									}) : s;
							},
							state.bv.a4);
						var heroineName = function () {
							var _v0 = A2($elm$core$Dict$get, targetHeroineId, state.U);
							if (!_v0.$) {
								var h = _v0.a;
								return h.e;
							} else {
								return targetHeroineId;
							}
						}();
						var focus = state.bv;
						return _Utils_Tuple2(
							_Utils_update(
								state,
								{
									bv: _Utils_update(
										focus,
										{a4: updatedSlots})
								}),
							$author$project$Domain$Types$ActionSuccess(
								{
									s: 0,
									u: $elm$core$Maybe$Just('已切換傾心至「' + (heroineName + '」，冷卻 6 格'))
								}));
					}
				}
			}
		}
	});
var $elm$url$Url$addPort = F2(
	function (maybePort, starter) {
		if (maybePort.$ === 1) {
			return starter;
		} else {
			var port_ = maybePort.a;
			return starter + (':' + $elm$core$String$fromInt(port_));
		}
	});
var $elm$url$Url$addPrefixed = F3(
	function (prefix, maybeSegment, starter) {
		if (maybeSegment.$ === 1) {
			return starter;
		} else {
			var segment = maybeSegment.a;
			return _Utils_ap(
				starter,
				_Utils_ap(prefix, segment));
		}
	});
var $elm$url$Url$toString = function (url) {
	var http = function () {
		var _v0 = url.bT;
		if (!_v0) {
			return 'http://';
		} else {
			return 'https://';
		}
	}();
	return A3(
		$elm$url$Url$addPrefixed,
		'#',
		url.bw,
		A3(
			$elm$url$Url$addPrefixed,
			'?',
			url.bU,
			_Utils_ap(
				A2(
					$elm$url$Url$addPort,
					url.bM,
					_Utils_ap(http, url.bz)),
				url.bK)));
};
var $author$project$Domain$Types$DailyLimitReached = 2;
var $elm$core$List$append = F2(
	function (xs, ys) {
		if (!ys.b) {
			return xs;
		} else {
			return A3($elm$core$List$foldr, $elm$core$List$cons, ys, xs);
		}
	});
var $elm$core$List$concat = function (lists) {
	return A3($elm$core$List$foldr, $elm$core$List$append, _List_Nil, lists);
};
var $elm$core$List$concatMap = F2(
	function (f, list) {
		return $elm$core$List$concat(
			A2($elm$core$List$map, f, list));
	});
var $author$project$Domain$Engine$findShopItem = F2(
	function (state, itemId) {
		return $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (item) {
					return _Utils_eq(item.H, itemId);
				},
				A2(
					$elm$core$List$concatMap,
					function (l) {
						return l.ai;
					},
					$elm$core$Dict$values(state.az))));
	});
var $author$project$Domain$Engine$useSupplyItem = F2(
	function (state, itemId) {
		var _v0 = A2($author$project$Domain$Engine$findShopItem, state, itemId);
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '無效的補給品', b: 6}));
		} else {
			var item = _v0.a;
			var _v1 = item.b0;
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '此物品無法使用', b: 4}));
			} else {
				var restore = _v1.a;
				var used = A2(
					$elm$core$Maybe$withDefault,
					0,
					A2($elm$core$Dict$get, itemId, state.bo));
				var player = state.o;
				var limitOk = function () {
					var _v2 = item.ac;
					if (_v2.$ === 1) {
						return true;
					} else {
						var limit = _v2.a;
						return _Utils_cmp(used, limit) < 0;
					}
				}();
				if (A2($author$project$Domain$Engine$itemCount, state, itemId) <= 0) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '背包中沒有此物品', b: 4}));
				} else {
					if (!limitOk) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{a: '今日飲用次數已達上限', b: 2}));
					} else {
						if (_Utils_cmp(player.X, player.ah) > -1) {
							return _Utils_Tuple2(
								state,
								$author$project$Domain$Types$ActionFailure(
									{a: '體力已滿', b: 4}));
						} else {
							var updatedUses = A3($elm$core$Dict$insert, itemId, used + 1, state.bo);
							var updatedPlayer = _Utils_update(
								player,
								{
									bC: A2($author$project$Domain$Engine$consumeItem, itemId, player.bC),
									X: A3($author$project$Domain$Engine$clamp, 0, player.ah, player.X + restore)
								});
							return _Utils_Tuple2(
								_Utils_update(
									state,
									{bo: updatedUses, o: updatedPlayer}),
								$author$project$Domain$Types$ActionSuccess(
									{
										s: 0,
										u: $elm$core$Maybe$Just(
											'使用 ' + (item.e + ('，回復 ' + ($elm$core$String$fromInt(restore) + ' 體力'))))
									}));
						}
					}
				}
			}
		}
	});
var $author$project$Main$update = F2(
	function (msg, model) {
		switch (msg.$) {
			case 0:
				var urlRequest = msg.a;
				if (!urlRequest.$) {
					var url = urlRequest.a;
					return _Utils_Tuple2(
						model,
						A2(
							$elm$browser$Browser$Navigation$pushUrl,
							model.aQ,
							$elm$url$Url$toString(url)));
				} else {
					var href = urlRequest.a;
					return _Utils_Tuple2(
						model,
						$elm$browser$Browser$Navigation$load(href));
				}
			case 1:
				var url = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{bb: url}),
					$elm$core$Platform$Cmd$none);
			case 2:
				var tab = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{m: $author$project$Main$NormalMode, t: tab, d: $elm$core$Maybe$Nothing}),
					$elm$core$Platform$Cmd$none);
			case 3:
				var locationId = msg.a;
				var _v2 = A2($author$project$Domain$Engine$enterLocation, locationId, model.c);
				var newState = _v2.a;
				var result = _v2.b;
				if (!result.$) {
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								m: $author$project$Main$LocationMode(locationId),
								c: newState,
								d: $elm$core$Maybe$Nothing
							}),
						$elm$core$Platform$Cmd$none);
				} else {
					var message = result.a.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								d: $elm$core$Maybe$Just(message)
							}),
						$elm$core$Platform$Cmd$none);
				}
			case 4:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{m: $author$project$Main$NormalMode, t: 0, d: $elm$core$Maybe$Nothing}),
					$elm$core$Platform$Cmd$none);
			case 5:
				var locationId = msg.a;
				var actionId = msg.b;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A3($author$project$Domain$Engine$executeMapAction, model.c, locationId, actionId));
			case 6:
				var itemId = msg.a;
				var quantity = msg.b;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A3($author$project$Domain$Engine$buyItem, model.c, itemId, quantity));
			case 7:
				var itemId = msg.a;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A2($author$project$Domain$Engine$useSupplyItem, model.c, itemId));
			case 8:
				var slotIndex = msg.a;
				var heroineId = msg.b;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A3($author$project$Domain$Engine$switchFocus, model.c, slotIndex, heroineId));
			case 9:
				var eventId = msg.a;
				var prompt = {v: eventId, a: ''};
				var _v4 = A3($author$project$Domain$Engine$startEvent, model.c, eventId, false);
				var newState = _v4.a;
				var result = _v4.b;
				if (result.$ === 1) {
					var reason = result.a.b;
					var message = result.a.a;
					return (reason === 5) ? _Utils_Tuple2(
						_Utils_update(
							model,
							{
								n: $elm$core$Maybe$Just(
									_Utils_update(
										prompt,
										{a: message})),
								c: newState,
								d: $elm$core$Maybe$Nothing
							}),
						$elm$core$Platform$Cmd$none) : _Utils_Tuple2(
						_Utils_update(
							model,
							{
								n: $elm$core$Maybe$Nothing,
								c: newState,
								d: $elm$core$Maybe$Just(message)
							}),
						$elm$core$Platform$Cmd$none);
				} else {
					return A2(
						$author$project$Main$applyResult,
						_Utils_update(
							model,
							{n: $elm$core$Maybe$Nothing}),
						_Utils_Tuple2(newState, result));
				}
			case 10:
				var _v6 = model.n;
				if (_v6.$ === 1) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var prompt = _v6.a;
					return A2(
						$author$project$Main$applyResult,
						_Utils_update(
							model,
							{n: $elm$core$Maybe$Nothing}),
						A3($author$project$Domain$Engine$startEvent, model.c, prompt.v, true));
				}
			case 11:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							n: $elm$core$Maybe$Nothing,
							d: $elm$core$Maybe$Just('已取消，可先處理尚未完成的主動事件。')
						}),
					$elm$core$Platform$Cmd$none);
			case 12:
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					$author$project$Domain$Engine$advanceDialogue(model.c));
			case 13:
				var choiceIndex = msg.a;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A2($author$project$Domain$Engine$selectChoice, model.c, choiceIndex));
			case 14:
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{m: $author$project$Main$NormalMode, t: 0, d: $elm$core$Maybe$Nothing}),
					$author$project$Domain$Engine$acknowledgeSettlement(model.c));
			case 15:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							m: $author$project$Main$NormalMode,
							n: $elm$core$Maybe$Nothing,
							c: $author$project$Domain$Engine$newGame,
							t: 0,
							d: $elm$core$Maybe$Just('新的三週開始了。')
						}),
					$elm$core$Platform$Cmd$none);
			default:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					$elm$core$Platform$Cmd$none);
		}
	});
var $elm$json$Json$Encode$string = _Json_wrap;
var $elm$html$Html$Attributes$stringProperty = F2(
	function (key, string) {
		return A2(
			_VirtualDom_property,
			key,
			$elm$json$Json$Encode$string(string));
	});
var $elm$html$Html$Attributes$class = $elm$html$Html$Attributes$stringProperty('className');
var $elm$html$Html$div = _VirtualDom_node('div');
var $author$project$Contract$ViewModel$ChoiceNodeVM = 1;
var $author$project$Contract$ViewModel$LineNodeVM = 0;
var $author$project$Contract$ViewModel$getCurrentDialogueState = function (state) {
	var _v0 = state.cf;
	if (_v0.$ === 1) {
		return $elm$core$Maybe$Nothing;
	} else {
		var session = _v0.a;
		var _v1 = A2($elm$core$Dict$get, session.v, state.T);
		if (_v1.$ === 1) {
			return $elm$core$Maybe$Nothing;
		} else {
			var ev = _v1.a;
			var base = $author$project$Domain$Types$baseOf(ev);
			var _v2 = A2($author$project$Domain$Engine$findNode, ev, session.cl);
			_v2$2:
			while (true) {
				if (!_v2.$) {
					switch (_v2.a.$) {
						case 0:
							var lineNode = _v2.a.a;
							var speakerName = function () {
								var _v3 = lineNode.cL;
								switch (_v3.$) {
									case 0:
										return '旁白';
									case 1:
										return '你';
									default:
										var id = _v3.a;
										return A2(
											$elm$core$Maybe$withDefault,
											id,
											A2(
												$elm$core$Maybe$map,
												function ($) {
													return $.e;
												},
												A2($elm$core$Dict$get, id, state.U)));
								}
							}();
							return $elm$core$Maybe$Just(
								{
									as: _List_Nil,
									v: base.j,
									S: base.z,
									aw: lineNode.aw,
									aW: 0,
									aD: lineNode.aD,
									a5: $elm$core$Maybe$Just(speakerName),
									aG: $elm$core$Maybe$Just(lineNode.aG)
								});
						case 1:
							var choiceNode = _v2.a.a;
							return $elm$core$Maybe$Just(
								{
									as: A2(
										$elm$core$List$indexedMap,
										F2(
											function (index, option) {
												return {
													bk: index,
													bD: A2($author$project$Domain$Engine$canExecuteChoiceCondition, state, option.bm),
													V: option.V,
													bF: A2($author$project$Domain$Engine$choiceLockReason, state, option.bm)
												};
											}),
										choiceNode.as),
									v: base.j,
									S: base.z,
									aw: $elm$core$Maybe$Nothing,
									aW: 1,
									aD: $elm$core$Maybe$Nothing,
									a5: $elm$core$Maybe$Nothing,
									aG: $elm$core$Maybe$Nothing
								});
						default:
							break _v2$2;
					}
				} else {
					break _v2$2;
				}
			}
			return $elm$core$Maybe$Nothing;
		}
	}
};
var $author$project$Contract$ViewModel$FinalChoiceVM = function (a) {
	return {$: 1, a: a};
};
var $author$project$Contract$ViewModel$FriendBittersweetVM = function (a) {
	return {$: 3, a: a};
};
var $author$project$Contract$ViewModel$RomanceVM = function (a) {
	return {$: 0, a: a};
};
var $author$project$Contract$ViewModel$ShurabaSpecialVM = function (a) {
	return {$: 2, a: a};
};
var $author$project$Contract$ViewModel$SoloGrowthVM = function (a) {
	return {$: 4, a: a};
};
var $author$project$Contract$ViewModel$SoloPlainVM = {$: 5};
var $author$project$Domain$Engine$statLabel = function (stat) {
	switch (stat) {
		case 0:
			return '知性';
		case 1:
			return '體格';
		default:
			return '魅力';
	}
};
var $author$project$Contract$ViewModel$intelCategoryLabel = function (category) {
	switch (category) {
		case 0:
			return '作息線索';
		case 1:
			return '送禮喜好';
		default:
			return '心防與地雷';
	}
};
var $author$project$Contract$ViewModel$toHeroineProfileVM = F2(
	function (state, heroine) {
		var unlocked = A2(
			$elm$core$List$filterMap,
			function (id) {
				return A2(
					$elm$core$Maybe$map,
					function (intel) {
						return {
							ar: $author$project$Contract$ViewModel$intelCategoryLabel(intel.aa),
							j: intel.j,
							aF: intel.aF
						};
					},
					A2($elm$core$Dict$get, id, state.bB));
			},
			$elm$core$Set$toList(heroine.b7));
		var statusIs = F2(
			function (id, targetStatus) {
				var _v0 = A2($elm$core$Dict$get, id, state.T);
				if (_v0.$ === 1) {
					return false;
				} else {
					var ev = _v0.a;
					return _Utils_eq(
						$author$project$Domain$Types$statusOf(ev),
						targetStatus);
				}
			});
		return {
			aH: heroine.aH,
			bu: A2(statusIs, heroine.cs, 2),
			w: heroine.j,
			bA: A2(statusIs, heroine.cx, 2),
			e: heroine.e,
			A: heroine.A,
			b6: unlocked,
			b8: A2($author$project$Domain$Engine$hasNegativeFlag, state, heroine.j)
		};
	});
var $author$project$Contract$ViewModel$getEndingResult = function (state) {
	var profileById = function (id) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Contract$ViewModel$toHeroineProfileVM(state),
			A2($elm$core$Dict$get, id, state.U));
	};
	return A2(
		$elm$core$Maybe$map,
		function (ending) {
			switch (ending.$) {
				case 0:
					var id = ending.a;
					var _v1 = profileById(id);
					if (!_v1.$) {
						var profile = _v1.a;
						return $author$project$Contract$ViewModel$RomanceVM(profile);
					} else {
						return $author$project$Contract$ViewModel$SoloPlainVM;
					}
				case 1:
					var ids = ending.a;
					return $author$project$Contract$ViewModel$FinalChoiceVM(
						A2($elm$core$List$filterMap, profileById, ids));
				case 2:
					var ids = ending.a;
					return $author$project$Contract$ViewModel$ShurabaSpecialVM(
						A2($elm$core$List$filterMap, profileById, ids));
				case 3:
					var id = ending.a;
					var _v2 = profileById(id);
					if (!_v2.$) {
						var profile = _v2.a;
						return $author$project$Contract$ViewModel$FriendBittersweetVM(profile);
					} else {
						return $author$project$Contract$ViewModel$SoloPlainVM;
					}
				case 4:
					var mStat = ending.a;
					return $author$project$Contract$ViewModel$SoloGrowthVM(
						A2($elm$core$Maybe$map, $author$project$Domain$Engine$statLabel, mStat));
				default:
					return $author$project$Contract$ViewModel$SoloPlainVM;
			}
		},
		state.co);
};
var $author$project$Domain$Engine$slotLabel = function (slot) {
	switch (slot) {
		case 0:
			return '早晨';
		case 1:
			return '午後';
		case 2:
			return '傍晚';
		default:
			return '夜晚';
	}
};
var $author$project$Domain$Engine$weatherLabel = function (weather) {
	switch (weather) {
		case 0:
			return '晴天';
		case 1:
			return '多雲';
		default:
			return '雨天';
	}
};
var $author$project$Contract$ViewModel$getHudState = function (state) {
	var player = state.o;
	var clock = state.ab;
	return {
		ad: clock.ad,
		aM: clock.aM,
		aO: clock.aO,
		ag: clock.ag,
		ah: player.ah,
		aA: player.aA,
		aj: clock.aj,
		b$: $author$project$Domain$Engine$slotLabel(clock.aj),
		X: player.X,
		Y: player.Y,
		ao: clock.ao,
		ca: $author$project$Domain$Engine$weatherLabel(clock.ao)
	};
};
var $author$project$Contract$ViewModel$itemName = function (itemId) {
	return A2(
		$elm$core$Maybe$withDefault,
		itemId,
		A2($elm$core$Dict$get, itemId, $author$project$Domain$Data$itemNames));
};
var $author$project$Contract$ViewModel$getLastEventSettlement = function (state) {
	return A2(
		$elm$core$Maybe$map,
		function (s) {
			return {
				aK: A2($elm$core$List$map, $author$project$Contract$ViewModel$itemName, s.aK),
				S: s.S,
				a0: s.a0,
				J: s.J,
				a9: s.a9,
				ba: s.ba
			};
		},
		state.cA);
};
var $elm$virtual_dom$VirtualDom$node = function (tag) {
	return _VirtualDom_node(
		_VirtualDom_noScript(tag));
};
var $elm$html$Html$node = $elm$virtual_dom$VirtualDom$node;
var $author$project$Main$styles = '\r\n:root {\r\n  --bg: #faf6f3;\r\n  --surface: #ffffff;\r\n  --surface-alt: #fbf1ee;\r\n  --ink: #3b3038;\r\n  --muted: #8a7a83;\r\n  --line: #ecdde2;\r\n  --accent: #d96b8a;\r\n  --accent-deep: #b84d70;\r\n  --accent-soft: #f9e4eb;\r\n  --gold: #c9964c;\r\n  --ok: #4a9a6a;\r\n  --danger: #c95656;\r\n  --shadow: 0 6px 22px rgba(120, 70, 90, 0.08);\r\n}\r\n* { box-sizing: border-box; }\r\nbody {\r\n  margin: 0;\r\n  background: var(--bg);\r\n  color: var(--ink);\r\n  font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif;\r\n  font-size: 14px;\r\n  line-height: 1.6;\r\n}\r\n.app { max-width: 1120px; margin: 0 auto; padding: 18px 20px 60px; }\r\n.hud {\r\n  background: linear-gradient(135deg, #fff 0%, #fdf3f6 100%);\r\n  border: 1px solid var(--line);\r\n  border-radius: 16px;\r\n  padding: 16px 20px;\r\n  box-shadow: var(--shadow);\r\n}\r\n.hud-top { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; }\r\n.hud-brand { display: flex; align-items: center; gap: 8px; }\r\n.brand-mark { font-size: 22px; color: var(--accent); }\r\n.brand-title { font-size: 20px; font-weight: 700; letter-spacing: 2px; }\r\n.hud-time { display: flex; gap: 8px; flex-wrap: wrap; }\r\n.pill {\r\n  padding: 4px 11px; border-radius: 999px; font-size: 12px; font-weight: 600;\r\n  background: var(--accent-soft); color: var(--accent-deep); border: 1px solid var(--line);\r\n}\r\n.pill-day { background: var(--ink); color: #fff; border-color: var(--ink); }\r\n.pill-holiday { background: #fff2d9; color: #a9701c; }\r\n.pill-weekday { background: #eef3f7; color: #5b7388; }\r\n.hud-resources {\r\n  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;\r\n  margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--line);\r\n}\r\n.stamina-block { flex: 1 1 220px; min-width: 200px; }\r\n.resource-label { font-size: 12px; font-weight: 700; color: var(--muted); }\r\n.stamina-track {\r\n  height: 9px; border-radius: 99px; background: #f0e3e8; overflow: hidden; margin: 4px 0 2px;\r\n}\r\n.stamina-fill { height: 100%; background: linear-gradient(90deg, #e58aa4, var(--accent)); border-radius: 99px; transition: width .3s; }\r\n.stamina-hint { font-size: 11px; color: var(--muted); }\r\n.resource-chip {\r\n  display: flex; flex-direction: column; align-items: center; min-width: 64px;\r\n  padding: 4px 12px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line);\r\n}\r\n.chip-label { font-size: 11px; color: var(--muted); }\r\n.chip-value { font-size: 17px; font-weight: 700; }\r\n.chip-value.money { color: var(--gold); }\r\n.nav { display: flex; gap: 8px; margin: 16px 0; flex-wrap: wrap; }\r\n.nav-btn {\r\n  border: 1px solid var(--line); background: var(--surface); color: var(--muted);\r\n  padding: 8px 18px; border-radius: 10px; cursor: pointer; font: inherit; font-weight: 600;\r\n  transition: all .15s;\r\n}\r\n.nav-btn:hover { border-color: var(--accent); color: var(--accent-deep); }\r\n.nav-btn.active { background: var(--accent); color: #fff; border-color: var(--accent); box-shadow: var(--shadow); }\r\n.panel {\r\n  background: var(--surface); border: 1px solid var(--line); border-radius: 16px;\r\n  padding: 20px; box-shadow: var(--shadow);\r\n}\r\n.panel-header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }\r\n.panel-header h2 { margin: 0; font-size: 18px; }\r\n.header-left { display: flex; align-items: center; gap: 12px; }\r\n.subtitle { font-size: 12px; color: var(--muted); }\r\n.section-title { font-size: 14px; margin: 4px 0 10px; color: var(--accent-deep); }\r\n.location-grid, .profile-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }\r\n.card {\r\n  background: var(--surface); border: 1px solid var(--line); border-radius: 12px;\r\n  padding: 14px; display: flex; flex-direction: column; gap: 8px;\r\n}\r\n.location-card { background: linear-gradient(180deg, #fff 0%, #fff9fb 100%); }\r\n.card-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\r\n.card-title-row h3 { margin: 0; font-size: 15px; }\r\n.card-meta { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; min-height: 24px; }\r\n.heroine-tags { display: flex; gap: 5px; flex-wrap: wrap; }\r\n.heroine-tag { font-size: 11px; padding: 2px 8px; border-radius: 8px; background: var(--accent-soft); color: var(--accent-deep); font-weight: 600; }\r\n.muted { color: var(--muted); font-size: 12px; }\r\n.muted-center { text-align: center; color: var(--muted); padding: 40px; }\r\n.badge { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; white-space: nowrap; }\r\n.badge-event { background: #ffe9d6; color: #b96c20; }\r\n.badge-shop, .badge-ready { background: #e5f6ec; color: var(--ok); }\r\n.badge-trust { background: var(--accent-soft); color: var(--accent-deep); }\r\n.badge-passive { background: #fff0d9; color: #b9771f; }\r\n.badge-active { background: #e8f0fb; color: #4a75b0; }\r\n.badge-cool { background: #f0e9ed; color: var(--muted); }\r\n.badge-muted { background: #f2ecf0; color: var(--muted); }\r\n.badge-danger { background: #fde8e8; color: var(--danger); }\r\n.btn {\r\n  border: none; border-radius: 9px; padding: 9px 16px; font: inherit; font-weight: 700;\r\n  cursor: pointer; transition: all .15s; align-self: flex-start;\r\n}\r\n.btn:disabled { opacity: .45; cursor: not-allowed; }\r\n.btn-primary { background: var(--accent); color: #fff; }\r\n.btn-primary:hover:not(:disabled) { background: var(--accent-deep); }\r\n.btn-romance { background: linear-gradient(90deg, #e17a9b, #c95880); color: #fff; }\r\n.btn-romance:hover:not(:disabled) { filter: brightness(.94); }\r\n.btn-outline { background: #fff; color: var(--accent-deep); border: 1px solid var(--accent); }\r\n.btn-outline:hover:not(:disabled) { background: var(--accent-soft); }\r\n.btn-ghost { background: transparent; color: var(--muted); }\r\n.btn-ghost:hover { color: var(--ink); }\r\n.btn-danger { background: var(--danger); color: #fff; }\r\n.btn-sm { padding: 6px 12px; font-size: 12px; }\r\n.btn-xs { padding: 4px 9px; font-size: 11px; }\r\n.detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }\r\n.detail-col { min-width: 0; }\r\n.stack, .stack-sm { display: flex; flex-direction: column; gap: 10px; }\r\n.row-card { flex-direction: row; align-items: center; justify-content: space-between; gap: 12px; }\r\n.row-info { flex: 1; min-width: 0; }\r\n.row-title { font-weight: 700; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\r\n.row-desc { font-size: 12px; color: var(--muted); }\r\n.row-meta { font-size: 11px; color: var(--gold); }\r\n.row-warn { font-size: 11px; color: var(--danger); }\r\n.price-tag { font-size: 12px; color: var(--gold); font-weight: 700; }\r\n.qty-tag { font-size: 12px; color: var(--accent-deep); }\r\n.empty-note { color: var(--muted); }\r\n.event-row { border-top: 1px dashed var(--line); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }\r\n.event-row:first-child { border-top: none; padding-top: 0; }\r\n.event-row-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\r\n.revoke-warn { font-size: 11px; color: var(--danger); background: #fdeeee; padding: 4px 8px; border-radius: 6px; }\r\n.focus-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; margin-bottom: 20px; }\r\n.slot-index { font-size: 11px; color: var(--muted); font-weight: 700; }\r\n.slot-heroine { font-size: 15px; color: var(--accent-deep); }\r\n.switch-row { display: flex; gap: 6px; flex-wrap: wrap; }\r\n.focus-details { display: flex; flex-direction: column; gap: 14px; }\r\n.potential-event { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; background: #fffdfd; }\r\n.potential-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\r\n.time-hint { font-size: 11px; color: var(--gold); margin-top: 4px; }\r\n.condition-list { list-style: none; margin: 6px 0 0; padding: 0; font-size: 12px; }\r\n.condition-list li { padding: 1px 0; }\r\n.condition-list li.met { color: var(--ok); }\r\n.condition-list li.unmet { color: var(--muted); }\r\n.status-tag { font-size: 11px; font-weight: 700; margin-left: auto; }\r\n.status-locked { color: var(--muted); }\r\n.status-available { color: var(--ok); }\r\n.status-completed { color: var(--accent); }\r\n.status-expired, .status-revoked { color: var(--danger); }\r\n.bio { margin: 0; font-size: 13px; color: var(--ink); }\r\n.stage-tags { display: flex; gap: 6px; flex-wrap: wrap; }\r\n.intel-title { margin: 6px 0 0; font-size: 12px; color: var(--accent-deep); }\r\n.intel-list { margin: 4px 0 0; padding-left: 18px; font-size: 12px; }\r\n.intel-list li { margin-bottom: 4px; }\r\n.intel-cat { color: var(--accent-deep); font-weight: 700; }\r\n.toast {\r\n  position: fixed; right: 20px; bottom: 20px; max-width: 420px; z-index: 60;\r\n  background: var(--ink); color: #fff; padding: 10px 14px; border-radius: 10px;\r\n  box-shadow: 0 10px 30px rgba(0,0,0,.18); display: flex; align-items: center; gap: 12px;\r\n  font-size: 13px;\r\n}\r\n.toast-close { background: none; border: none; color: #e6c8d2; cursor: pointer; font-size: 14px; }\r\n.overlay {\r\n  position: fixed; inset: 0; z-index: 80;\r\n  background: rgba(45, 30, 40, .45); display: flex; align-items: center; justify-content: center;\r\n  padding: 20px;\r\n}\r\n.modal {\r\n  background: var(--surface); border-radius: 16px; padding: 24px; width: 100%; max-width: 560px;\r\n  box-shadow: 0 20px 60px rgba(60, 30, 45, .25); border: 1px solid var(--line);\r\n}\r\n.modal-sm { max-width: 420px; }\r\n.modal h3 { margin: 0 0 10px; }\r\n.modal p { margin: 0 0 14px; }\r\n.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 18px; }\r\n.dialogue-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: 10px; }\r\n.dialogue-event { font-size: 12px; color: var(--muted); font-weight: 700; }\r\n.speaker-row { display: flex; align-items: center; gap: 8px; margin-top: 14px; flex-wrap: wrap; }\r\n.speaker-name { font-size: 16px; font-weight: 700; color: var(--accent-deep); }\r\n.expr-tag { font-size: 11px; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 8px; border-radius: 6px; }\r\n.sfx-tag { font-size: 11px; color: var(--gold); }\r\n.dialogue-text { font-size: 16px; line-height: 1.9; margin: 12px 0 6px; min-height: 70px; }\r\n.choice-list { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }\r\n.choice-btn {\r\n  text-align: left; background: #fff; border: 1px solid var(--line); border-radius: 10px;\r\n  padding: 11px 14px; font: inherit; cursor: pointer; display: flex; justify-content: space-between;\r\n  align-items: center; gap: 10px; transition: all .15s;\r\n}\r\n.choice-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }\r\n.choice-btn.locked { opacity: .5; cursor: not-allowed; }\r\n.lock-reason { font-size: 11px; color: var(--muted); }\r\n.settlement-title { font-size: 16px; font-weight: 700; color: var(--accent-deep); margin-bottom: 10px; }\r\n.settlement-grid { display: flex; gap: 12px; margin-bottom: 12px; }\r\n.settlement-stat { flex: 1; background: var(--surface-alt); border-radius: 10px; padding: 8px 12px; display: flex; justify-content: space-between; }\r\n.settlement-label { font-size: 12px; color: var(--muted); }\r\n.delta-plus { color: var(--ok); font-weight: 700; }\r\n.delta-minus { color: var(--danger); font-weight: 700; }\r\n.settlement-line, .settlement-warn { font-size: 12px; margin-bottom: 8px; }\r\n.settlement-warn { color: var(--danger); background: #fdeeee; padding: 6px 10px; border-radius: 8px; }\r\n.settlement-block { font-size: 12px; margin-bottom: 8px; }\r\n.settlement-block ul { margin: 4px 0 0; padding-left: 18px; }\r\n.ending-modal { max-width: 580px; text-align: center; }\r\n.ending-kicker { font-size: 12px; color: var(--muted); letter-spacing: 3px; }\r\n.ending-title { font-size: 24px; color: var(--accent-deep); margin: 8px 0; }\r\n.ending-desc { font-size: 14px; color: var(--ink); }\r\n.ending-profile { text-align: left; flex-direction: row; align-items: center; flex-wrap: wrap; }\r\n.ending-profile .muted { flex-basis: 100%; }\r\n.ending-modal .modal-actions { justify-content: center; }\r\n@media (max-width: 760px) {\r\n  .detail-grid { grid-template-columns: 1fr; }\r\n  .hud-resources { gap: 8px; }\r\n}\r\n';
var $elm$virtual_dom$VirtualDom$text = _VirtualDom_text;
var $elm$html$Html$text = $elm$virtual_dom$VirtualDom$text;
var $author$project$Contract$ViewModel$getHeroineProfiles = function (state) {
	return A2(
		$elm$core$List$map,
		$author$project$Contract$ViewModel$toHeroineProfileVM(state),
		$elm$core$Dict$values(state.U));
};
var $elm$core$Maybe$andThen = F2(
	function (callback, maybeValue) {
		if (!maybeValue.$) {
			var value = maybeValue.a;
			return callback(value);
		} else {
			return $elm$core$Maybe$Nothing;
		}
	});
var $author$project$Contract$ViewModel$getInventory = function (state) {
	return A2(
		$elm$core$List$filterMap,
		function (_v0) {
			var itemId = _v0.a;
			var quantity = _v0.b;
			if (quantity <= 0) {
				return $elm$core$Maybe$Nothing;
			} else {
				var used = A2(
					$elm$core$Maybe$withDefault,
					0,
					A2($elm$core$Dict$get, itemId, state.bo));
				var name = A2(
					$elm$core$Maybe$withDefault,
					itemId,
					A2($elm$core$Dict$get, itemId, $author$project$Domain$Data$itemNames));
				var mItem = $elm$core$List$head(
					A2(
						$elm$core$List$filter,
						function (i) {
							return _Utils_eq(i.H, itemId);
						},
						A2(
							$elm$core$List$concatMap,
							function (l) {
								return l.ai;
							},
							$elm$core$Dict$values(state.az))));
				var isSupply = A2(
					$elm$core$Maybe$withDefault,
					false,
					A2(
						$elm$core$Maybe$map,
						function (i) {
							return !_Utils_eq(i.b0, $elm$core$Maybe$Nothing);
						},
						mItem));
				var description = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.i;
						},
						mItem));
				var _v1 = _Utils_Tuple2(
					mItem,
					A2(
						$elm$core$Maybe$andThen,
						function ($) {
							return $.b0;
						},
						mItem));
				if ((!_v1.a.$) && (!_v1.b.$)) {
					var item = _v1.a.a;
					var restore = _v1.b.a;
					var limitOk = function () {
						var _v2 = item.ac;
						if (_v2.$ === 1) {
							return true;
						} else {
							var limit = _v2.a;
							return _Utils_cmp(used, limit) < 0;
						}
					}();
					var reason = (!limitOk) ? $elm$core$Maybe$Just('今日已達上限') : ((_Utils_cmp(state.o.X, state.o.ah) > -1) ? $elm$core$Maybe$Just('體力已滿') : $elm$core$Maybe$Nothing);
					var canUse = limitOk && (_Utils_cmp(state.o.X, state.o.ah) < 0);
					return $elm$core$Maybe$Just(
						{
							aI: canUse,
							i: description + ('（使用回復 ' + ($elm$core$String$fromInt(restore) + ' 體力）')),
							L: reason,
							aP: isSupply,
							H: itemId,
							e: name,
							a_: quantity
						});
				} else {
					return $elm$core$Maybe$Just(
						{aI: false, i: description, L: $elm$core$Maybe$Nothing, aP: isSupply, H: itemId, e: name, a_: quantity});
				}
			}
		},
		$elm$core$Dict$toList(state.o.bC));
};
var $author$project$Contract$ViewModel$actionVM = F2(
	function (state, action) {
		var enoughStamina = _Utils_cmp(
			state.o.X,
			A2($elm$core$Basics$max, 0, -action.J)) > -1;
		var reason = enoughStamina ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			'體力不足，需要 ' + ($elm$core$String$fromInt(-action.J) + ' 點'));
		return {bc: action.j, bh: enoughStamina, aL: action.aL, L: reason, V: action.V, aT: action.aT, J: action.J, a7: action.a7};
	});
var $author$project$Contract$ViewModel$shopCategoryLabel = function (category) {
	switch (category) {
		case 0:
			return '事件關鍵';
		case 1:
			return '體力補給';
		case 2:
			return '補償道歉';
		case 3:
			return '增幅裝備';
		default:
			return '情報刊物';
	}
};
var $author$project$Contract$ViewModel$shopItemVM = F2(
	function (state, item) {
		var used = A2(
			$elm$core$Maybe$withDefault,
			0,
			A2($elm$core$Dict$get, item.H, state.bo));
		var limitOk = function () {
			var _v0 = item.ac;
			if (_v0.$ === 1) {
				return true;
			} else {
				var limit = _v0.a;
				return _Utils_cmp(used, limit) < 0;
			}
		}();
		var canBuy = _Utils_cmp(state.o.aA, item.aB) > -1;
		return {
			bg: canBuy,
			aa: item.aa,
			ar: $author$project$Contract$ViewModel$shopCategoryLabel(item.aa),
			ac: item.ac,
			bp: used,
			i: item.i,
			L: canBuy ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just('金錢不足'),
			H: item.H,
			e: item.e,
			aB: item.aB
		};
	});
var $author$project$Contract$ViewModel$getShopItems = F2(
	function (state, locationId) {
		var _v0 = A2($elm$core$Dict$get, locationId, state.az);
		if (_v0.$ === 1) {
			return _List_Nil;
		} else {
			var location = _v0.a;
			return A2(
				$elm$core$List$map,
				$author$project$Contract$ViewModel$shopItemVM(state),
				location.ai);
		}
	});
var $author$project$Domain$Engine$heroineAtLocation = F2(
	function (state, locationId) {
		var clock = state.ab;
		var matches = function (rule) {
			return _Utils_eq(rule.ay, locationId) && (_Utils_eq(rule.aO, clock.aO) && (_Utils_eq(rule.aj, clock.aj) && ($elm$core$List$isEmpty(rule.aq) || A2($elm$core$List$member, clock.ao, rule.aq))));
		};
		return A2(
			$elm$core$List$filter,
			function (h) {
				return A2($elm$core$List$any, matches, h.a1);
			},
			$elm$core$Dict$values(state.U));
	});
var $author$project$Domain$Types$eventTypeOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).ae;
};
var $author$project$Domain$Engine$isTriggerableAt = F3(
	function (state, locationId, ev) {
		if ($author$project$Domain$Types$statusOf(ev) !== 1) {
			return false;
		} else {
			if (!ev.$) {
				var p = ev.a;
				var tw = p.P;
				var minDayOk = function () {
					var _v2 = tw.bG;
					if (_v2.$ === 1) {
						return true;
					} else {
						var d = _v2.a;
						return _Utils_cmp(state.ab.ad, d) > -1;
					}
				}();
				var maxDayOk = function () {
					var _v1 = tw.ag;
					if (_v1.$ === 1) {
						return true;
					} else {
						var d = _v1.a;
						return _Utils_cmp(state.ab.ad, d) < 1;
					}
				}();
				return _Utils_eq(p.ay, locationId) && (A2($elm$core$List$member, state.ab.aj, tw.ap) && (($elm$core$List$isEmpty(tw.aq) || A2($elm$core$List$member, state.ab.ao, tw.aq)) && (minDayOk && maxDayOk)));
			} else {
				return true;
			}
		}
	});
var $author$project$Contract$ViewModel$presentHeroineVM = F3(
	function (state, locationId, heroine) {
		var triggerable = A2(
			$elm$core$List$map,
			function (ev) {
				return {
					v: $author$project$Domain$Types$eventIdOf(ev),
					ae: $author$project$Domain$Types$eventTypeOf(ev),
					bY: A2(
						$elm$core$List$map,
						function (t) {
							return {
								v: $author$project$Domain$Types$eventIdOf(t),
								z: $author$project$Domain$Types$baseOf(t).z
							};
						},
						A2($author$project$Domain$Engine$pendingRevokes, state, ev)),
					z: $author$project$Domain$Types$baseOf(ev).z
				};
			},
			A2(
				$elm$core$List$filter,
				function (ev) {
					return _Utils_eq(
						$author$project$Domain$Types$heroineIdOf(ev),
						heroine.j) && A3($author$project$Domain$Engine$isTriggerableAt, state, locationId, ev);
				},
				$elm$core$Dict$values(state.T)));
		return {w: heroine.j, e: heroine.e, b5: triggerable, A: heroine.A};
	});
var $author$project$Contract$ViewModel$getLocationDetail = F2(
	function (state, locationId) {
		var location = A2($elm$core$Dict$get, locationId, state.az);
		var name = A2(
			$elm$core$Maybe$withDefault,
			locationId,
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.e;
				},
				location));
		var heroines = A2(
			$elm$core$List$map,
			A2($author$project$Contract$ViewModel$presentHeroineVM, state, locationId),
			A2($author$project$Domain$Engine$heroineAtLocation, state, locationId));
		var actions = A2(
			$elm$core$List$map,
			$author$project$Contract$ViewModel$actionVM(state),
			A2(
				$elm$core$Maybe$withDefault,
				_List_Nil,
				A2(
					$elm$core$Maybe$map,
					function ($) {
						return $.ch;
					},
					location)));
		return {
			bd: actions,
			ay: locationId,
			bE: name,
			bQ: heroines,
			ai: A2($author$project$Contract$ViewModel$getShopItems, state, locationId)
		};
	});
var $author$project$Contract$ViewModel$getMapLocations = function (state) {
	return A2(
		$elm$core$List$map,
		function (location) {
			var presentHeroines = A2($author$project$Domain$Engine$heroineAtLocation, state, location.j);
			var count = $elm$core$List$length(
				A2(
					$elm$core$List$filter,
					function (ev) {
						return A3($author$project$Domain$Engine$isTriggerableAt, state, location.j, ev) && A2(
							$elm$core$List$member,
							$author$project$Domain$Types$heroineIdOf(ev),
							A2(
								$elm$core$List$map,
								function ($) {
									return $.j;
								},
								presentHeroines));
					},
					$elm$core$Dict$values(state.T)));
			return {
				bx: !$elm$core$List$isEmpty(location.ai),
				ay: location.j,
				e: location.e,
				bP: A2(
					$elm$core$List$map,
					function ($) {
						return $.e;
					},
					presentHeroines),
				b4: count
			};
		},
		$elm$core$Dict$values(state.az));
};
var $author$project$Main$dedupe = function (list) {
	return A3(
		$elm$core$List$foldl,
		F2(
			function (item, acc) {
				return A2($elm$core$List$member, item, acc) ? acc : _Utils_ap(
					acc,
					_List_fromArray(
						[item]));
			}),
		_List_Nil,
		list);
};
var $author$project$Contract$ViewModel$getFocusOverview = function (state) {
	return {
		aR: state.bv.aR,
		a4: A2(
			$elm$core$List$map,
			function (slot) {
				return {
					bi: !slot.au,
					au: slot.au,
					w: slot.w,
					ax: A2(
						$elm$core$Maybe$andThen,
						function (id) {
							return A2(
								$elm$core$Maybe$map,
								function ($) {
									return $.e;
								},
								A2($elm$core$Dict$get, id, state.U));
						},
						slot.w),
					a3: slot.a3
				};
			},
			state.bv.a4)
	};
};
var $author$project$Contract$ViewModel$describeStat = F2(
	function (label, value) {
		return label + (' >= ' + $elm$core$String$fromInt(value));
	});
var $author$project$Contract$ViewModel$isWindowActiveNow = F2(
	function (state, tw) {
		var weatherOk = $elm$core$List$isEmpty(tw.aq) || A2($elm$core$List$member, state.ab.ao, tw.aq);
		var slotOk = $elm$core$List$isEmpty(tw.ap) || A2($elm$core$List$member, state.ab.aj, tw.ap);
		var dayOkMin = function () {
			var _v1 = tw.bG;
			if (_v1.$ === 1) {
				return true;
			} else {
				var d = _v1.a;
				return _Utils_cmp(state.ab.ad, d) > -1;
			}
		}();
		var dayOkMax = function () {
			var _v0 = tw.ag;
			if (_v0.$ === 1) {
				return true;
			} else {
				var d = _v0.a;
				return _Utils_cmp(state.ab.ad, d) < 1;
			}
		}();
		return dayOkMin && (dayOkMax && (slotOk && weatherOk));
	});
var $author$project$Contract$ViewModel$itemQuantity = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			0,
			A2($elm$core$Dict$get, itemId, state.o.bC));
	});
var $author$project$Contract$ViewModel$timeWindowHint = function (ev) {
	if (ev.$ === 1) {
		return $elm$core$Maybe$Nothing;
	} else {
		var p = ev.a;
		var weatherPart = $elm$core$List$isEmpty(p.P.aq) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			A2(
				$elm$core$String$join,
				'／',
				A2($elm$core$List$map, $author$project$Domain$Engine$weatherLabel, p.P.aq)));
		var slotPart = $elm$core$List$isEmpty(p.P.ap) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			A2(
				$elm$core$String$join,
				'／',
				A2($elm$core$List$map, $author$project$Domain$Engine$slotLabel, p.P.ap)));
		var dayPart = function () {
			var _v1 = _Utils_Tuple2(p.P.bG, p.P.ag);
			if (_v1.a.$ === 1) {
				if (_v1.b.$ === 1) {
					var _v2 = _v1.a;
					var _v3 = _v1.b;
					return $elm$core$Maybe$Nothing;
				} else {
					var _v5 = _v1.a;
					var maxDay = _v1.b.a;
					return $elm$core$Maybe$Just(
						'第 ' + ($elm$core$String$fromInt(maxDay) + ' 天前'));
				}
			} else {
				if (_v1.b.$ === 1) {
					var minDay = _v1.a.a;
					var _v4 = _v1.b;
					return $elm$core$Maybe$Just(
						'第 ' + ($elm$core$String$fromInt(minDay) + ' 天起'));
				} else {
					var minDay = _v1.a.a;
					var maxDay = _v1.b.a;
					return $elm$core$Maybe$Just(
						'第 ' + ($elm$core$String$fromInt(minDay) + ('~' + ($elm$core$String$fromInt(maxDay) + ' 天'))));
				}
			}
		}();
		var parts = A2(
			$elm$core$List$filterMap,
			$elm$core$Basics$identity,
			_List_fromArray(
				[dayPart, weatherPart, slotPart]));
		return $elm$core$List$isEmpty(parts) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			A2($elm$core$String$join, '・', parts));
	}
};
var $author$project$Contract$ViewModel$conditionsForEvent = F2(
	function (state, ev) {
		var windowConds = function () {
			if (!ev.$) {
				var p = ev.a;
				var _v4 = $author$project$Contract$ViewModel$timeWindowHint(ev);
				if (_v4.$ === 1) {
					return _List_Nil;
				} else {
					var hint = _v4.a;
					return _List_fromArray(
						[
							{
							i: '時間窗口：' + hint,
							G: A2($author$project$Contract$ViewModel$isWindowActiveNow, state, p.P)
						}
						]);
				}
			} else {
				return _List_Nil;
			}
		}();
		var pre = $author$project$Domain$Types$prereqsOf(ev);
		var statConds = A2(
			$elm$core$List$filterMap,
			function (_v2) {
				var label = _v2.a;
				var required = _v2.b;
				var current = _v2.c;
				return (required > 0) ? $elm$core$Maybe$Just(
					{
						i: A2($author$project$Contract$ViewModel$describeStat, label, required),
						G: _Utils_cmp(current, required) > -1
					}) : $elm$core$Maybe$Nothing;
			},
			_List_fromArray(
				[
					_Utils_Tuple3('知性', pre.a$.aN, state.o.Y.aN),
					_Utils_Tuple3('體格', pre.a$.aY, state.o.Y.aY),
					_Utils_Tuple3('魅力', pre.a$.aJ, state.o.Y.aJ)
				]));
		var itemConds = A2(
			$elm$core$List$map,
			function (id) {
				return {
					i: '持有道具：' + $author$project$Contract$ViewModel$itemName(id),
					G: A2($author$project$Contract$ViewModel$itemQuantity, state, id) > 0
				};
			},
			pre.cH);
		var heroine = A2(
			$elm$core$Dict$get,
			$author$project$Domain$Types$heroineIdOf(ev),
			state.U);
		var intelConds = A2(
			$elm$core$List$map,
			function (id) {
				var owned = function () {
					if (heroine.$ === 1) {
						return false;
					} else {
						var h = heroine.a;
						return A2($elm$core$Set$member, id, h.b7);
					}
				}();
				var intel = A2($elm$core$Dict$get, id, state.bB);
				var summary = A2(
					$elm$core$Maybe$withDefault,
					id,
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.aF;
						},
						intel));
				return {i: '情報：' + summary, G: owned};
			},
			pre.cG);
		var trustCond = function () {
			var _v0 = _Utils_Tuple2(heroine, pre.cB);
			if ((!_v0.a.$) && (!_v0.b.$)) {
				var h = _v0.a.a;
				var minTrust = _v0.b.a;
				return _List_fromArray(
					[
						{
						i: '信任度 >= ' + $elm$core$String$fromInt(minTrust),
						G: _Utils_cmp(h.A, minTrust) > -1
					}
					]);
			} else {
				return _List_Nil;
			}
		}();
		var flagConds = A2(
			$elm$core$List$map,
			function (flag) {
				return {
					i: '劇情旗標：' + flag,
					G: A2($elm$core$Set$member, flag, state.o.ct)
				};
			},
			pre.cF);
		var eventConds = A2(
			$elm$core$List$map,
			function (id) {
				var target = A2($elm$core$Dict$get, id, state.T);
				var title = A2(
					$elm$core$Maybe$withDefault,
					id,
					A2(
						$elm$core$Maybe$map,
						A2(
							$elm$core$Basics$composeR,
							$author$project$Domain$Types$baseOf,
							function ($) {
								return $.z;
							}),
						target));
				var done = A2(
					$elm$core$Maybe$withDefault,
					false,
					A2(
						$elm$core$Maybe$map,
						function (e) {
							return $author$project$Domain$Types$statusOf(e) === 2;
						},
						target));
				return {i: '完成事件：' + title, G: done};
			},
			pre.cp);
		return _Utils_ap(
			trustCond,
			_Utils_ap(
				statConds,
				_Utils_ap(
					intelConds,
					_Utils_ap(
						itemConds,
						_Utils_ap(
							flagConds,
							_Utils_ap(eventConds, windowConds))))));
	});
var $author$project$Contract$ViewModel$getHeroineFocusList = F2(
	function (state, heroineId) {
		var heroine = A2($elm$core$Dict$get, heroineId, state.U);
		var name = A2(
			$elm$core$Maybe$withDefault,
			heroineId,
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.e;
				},
				heroine));
		var trust = A2(
			$elm$core$Maybe$withDefault,
			0,
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.A;
				},
				heroine));
		var hasNeg = A2($author$project$Domain$Engine$hasNegativeFlag, state, heroineId);
		var potential = A2(
			$elm$core$List$map,
			function (ev) {
				var base = $author$project$Domain$Types$baseOf(ev);
				return {
					bn: A2($author$project$Contract$ViewModel$conditionsForEvent, state, ev),
					bq: (!base.aE) ? base.cw : base.z,
					v: base.j,
					ae: base.ae,
					aE: base.aE,
					b3: $author$project$Contract$ViewModel$timeWindowHint(ev)
				};
			},
			A2(
				$elm$core$List$filter,
				function (ev) {
					var base = $author$project$Domain$Types$baseOf(ev);
					return !(base.cv && (!hasNeg));
				},
				A2(
					$elm$core$List$filter,
					A2(
						$elm$core$Basics$composeR,
						$author$project$Domain$Types$heroineIdOf,
						$elm$core$Basics$eq(heroineId)),
					$elm$core$Dict$values(state.T))));
		return {w: heroineId, ax: name, bN: potential, A: trust};
	});
var $elm$html$Html$h2 = _VirtualDom_node('h2');
var $elm$html$Html$span = _VirtualDom_node('span');
var $author$project$Main$SwitchFocus = F2(
	function (a, b) {
		return {$: 8, a: a, b: b};
	});
var $elm$html$Html$button = _VirtualDom_node('button');
var $elm$json$Json$Encode$bool = _Json_wrap;
var $elm$html$Html$Attributes$boolProperty = F2(
	function (key, bool) {
		return A2(
			_VirtualDom_property,
			key,
			$elm$json$Json$Encode$bool(bool));
	});
var $elm$html$Html$Attributes$disabled = $elm$html$Html$Attributes$boolProperty('disabled');
var $elm$virtual_dom$VirtualDom$Normal = function (a) {
	return {$: 0, a: a};
};
var $elm$virtual_dom$VirtualDom$on = _VirtualDom_on;
var $elm$html$Html$Events$on = F2(
	function (event, decoder) {
		return A2(
			$elm$virtual_dom$VirtualDom$on,
			event,
			$elm$virtual_dom$VirtualDom$Normal(decoder));
	});
var $elm$html$Html$Events$onClick = function (msg) {
	return A2(
		$elm$html$Html$Events$on,
		'click',
		$elm$json$Json$Decode$succeed(msg));
};
var $elm$html$Html$strong = _VirtualDom_node('strong');
var $author$project$Main$viewFocusSlot = F2(
	function (slot, profiles) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card focus-slot')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('card-title-row')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('slot-index')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									'欄位 ' + $elm$core$String$fromInt(slot.a3 + 1))
								])),
							function () {
							var _v0 = slot.ax;
							if (!_v0.$) {
								var name = _v0.a;
								return A2(
									$elm$html$Html$strong,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('slot-heroine')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(name)
										]));
							} else {
								return A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('muted')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('尚未傾心')
										]));
							}
						}(),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class(
									'badge ' + (slot.bi ? 'badge-ready' : 'badge-cool'))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									slot.bi ? '可切換' : ('冷卻 ' + ($elm$core$String$fromInt(slot.au) + ' 格')))
								]))
						])),
					slot.bi ? A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('switch-row')
						]),
					A2(
						$elm$core$List$map,
						function (p) {
							return A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn btn-outline btn-xs'),
										$elm$html$Html$Attributes$disabled(
										_Utils_eq(
											$elm$core$Maybe$Just(p.w),
											slot.w)),
										$elm$html$Html$Events$onClick(
										A2($author$project$Main$SwitchFocus, slot.a3, p.w))
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('切換 → ' + p.e)
									]));
						},
						profiles)) : $elm$html$Html$text('')
				]));
	});
var $elm$html$Html$h3 = _VirtualDom_node('h3');
var $author$project$Main$badgeForType = function (eventType) {
	if (!eventType) {
		return 'badge-passive';
	} else {
		return 'badge-active';
	}
};
var $elm$html$Html$Attributes$classList = function (classes) {
	return $elm$html$Html$Attributes$class(
		A2(
			$elm$core$String$join,
			' ',
			A2(
				$elm$core$List$map,
				$elm$core$Tuple$first,
				A2($elm$core$List$filter, $elm$core$Tuple$second, classes))));
};
var $author$project$Contract$ViewModel$eventStatusLabel = function (status) {
	switch (status) {
		case 0:
			return '未解鎖';
		case 1:
			return '可觸發';
		case 2:
			return '已完成';
		case 3:
			return '已錯過';
		default:
			return '已撤銷';
	}
};
var $author$project$Contract$ViewModel$eventTypeLabel = function (eventType) {
	if (!eventType) {
		return '被動・限時';
	} else {
		return '主動・階段';
	}
};
var $elm$html$Html$li = _VirtualDom_node('li');
var $author$project$Main$statusClass = function (status) {
	switch (status) {
		case 0:
			return 'locked';
		case 1:
			return 'available';
		case 2:
			return 'completed';
		case 3:
			return 'expired';
		default:
			return 'revoked';
	}
};
var $elm$html$Html$ul = _VirtualDom_node('ul');
var $author$project$Main$viewPotentialEvent = function (ev) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('potential-event')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('potential-head')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class(
								'badge ' + $author$project$Main$badgeForType(ev.ae))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								$author$project$Contract$ViewModel$eventTypeLabel(ev.ae))
							])),
						A2(
						$elm$html$Html$strong,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(ev.bq)
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class(
								'status-tag status-' + $author$project$Main$statusClass(ev.aE))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								$author$project$Contract$ViewModel$eventStatusLabel(ev.aE))
							]))
					])),
				function () {
				var _v0 = ev.b3;
				if (!_v0.$) {
					var hint = _v0.a;
					return A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('time-hint')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('⏱ ' + hint)
							]));
				} else {
					return $elm$html$Html$text('');
				}
			}(),
				$elm$core$List$isEmpty(ev.bn) ? $elm$html$Html$text('') : A2(
				$elm$html$Html$ul,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('condition-list')
					]),
				A2(
					$elm$core$List$map,
					function (c) {
						return A2(
							$elm$html$Html$li,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$classList(
									_List_fromArray(
										[
											_Utils_Tuple2('met', c.G),
											_Utils_Tuple2('unmet', !c.G)
										]))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									_Utils_ap(
										c.G ? '✓ ' : '○ ',
										c.i))
								]));
					},
					ev.bn))
			]));
};
var $author$project$Main$viewHeroineFocus = function (detail) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card focus-detail')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('card-title-row')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h3,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(detail.ax + '・潛在事件')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('badge badge-trust')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								'信任 ' + $elm$core$String$fromInt(detail.A))
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('stack-sm')
					]),
				A2($elm$core$List$map, $author$project$Main$viewPotentialEvent, detail.bN))
			]));
};
var $author$project$Main$viewFocus = function (state) {
	var profiles = $author$project$Contract$ViewModel$getHeroineProfiles(state);
	var overview = $author$project$Contract$ViewModel$getFocusOverview(state);
	var focusedIds = $author$project$Main$dedupe(
		A2(
			$elm$core$List$filterMap,
			function ($) {
				return $.w;
			},
			overview.a4));
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('panel')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-header')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h2,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text('傾心系統')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('subtitle')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('切換瞬間生效並重置 6 格冷卻；每次消耗 1 格時間的行動使冷卻 -1')
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('focus-slots')
					]),
				A2(
					$elm$core$List$map,
					function (slot) {
						return A2($author$project$Main$viewFocusSlot, slot, profiles);
					},
					overview.a4)),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('focus-details')
					]),
				A2(
					$elm$core$List$map,
					function (id) {
						return $author$project$Main$viewHeroineFocus(
							A2($author$project$Contract$ViewModel$getHeroineFocusList, state, id));
					},
					focusedIds))
			]));
};
var $author$project$Main$UseSupplyItem = function (a) {
	return {$: 7, a: a};
};
var $author$project$Main$viewInventoryItem = function (item) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card row-card')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('row-info')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('row-title')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(item.e),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('qty-tag')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'×' + $elm$core$String$fromInt(item.a_))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('row-desc')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(item.i)
							])),
						function () {
						var _v0 = item.L;
						if (!_v0.$) {
							var reason = _v0.a;
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('row-warn')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(reason)
									]));
						} else {
							return $elm$html$Html$text('');
						}
					}()
					])),
				item.aP ? A2(
				$elm$html$Html$button,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('btn btn-outline btn-sm'),
						$elm$html$Html$Attributes$disabled(!item.aI),
						$elm$html$Html$Events$onClick(
						$author$project$Main$UseSupplyItem(item.H))
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('使用')
					])) : A2(
				$elm$html$Html$span,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('badge badge-muted')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('道具')
					]))
			]));
};
var $author$project$Main$viewInventory = function (items) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('panel')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-header')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h2,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text('背包')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('subtitle')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('關鍵道具與補給品；使用補給品不消耗時間格')
							]))
					])),
				$elm$core$List$isEmpty(items) ? A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('card empty-note')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('背包空空如也，到有商店的地點添購吧。')
					])) : A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('stack')
					]),
				A2($elm$core$List$map, $author$project$Main$viewInventoryItem, items))
			]));
};
var $author$project$Main$BackToMap = {$: 4};
var $author$project$Main$ExecuteAction = F2(
	function (a, b) {
		return {$: 5, a: a, b: b};
	});
var $author$project$Main$signed = function (n) {
	return (n >= 0) ? ('+' + $elm$core$String$fromInt(n)) : $elm$core$String$fromInt(n);
};
var $author$project$Main$statSummary = function (stats) {
	var parts = A2(
		$elm$core$List$filterMap,
		function (_v0) {
			var label = _v0.a;
			var value = _v0.b;
			return (value > 0) ? $elm$core$Maybe$Just(
				label + (' +' + $elm$core$String$fromInt(value))) : $elm$core$Maybe$Nothing;
		},
		_List_fromArray(
			[
				_Utils_Tuple2('知性', stats.aN),
				_Utils_Tuple2('體格', stats.aY),
				_Utils_Tuple2('魅力', stats.aJ)
			]));
	return $elm$core$List$isEmpty(parts) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
		A2($elm$core$String$join, '・', parts));
};
var $author$project$Main$viewAction = F2(
	function (locationId, action) {
		var effects = A2(
			$elm$core$String$join,
			'・',
			A2(
				$elm$core$List$filterMap,
				$elm$core$Basics$identity,
				_List_fromArray(
					[
						(!(!action.J)) ? $elm$core$Maybe$Just(
						'體力 ' + $author$project$Main$signed(action.J)) : $elm$core$Maybe$Nothing,
						(!(!action.aT)) ? $elm$core$Maybe$Just(
						'金錢 +' + $elm$core$String$fromInt(action.aT)) : $elm$core$Maybe$Nothing,
						$author$project$Main$statSummary(action.a7)
					])));
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card row-card')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('row-info')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('row-title')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(action.V)
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('row-desc')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(effects)
								])),
							function () {
							var _v0 = action.L;
							if (!_v0.$) {
								var reason = _v0.a;
								return A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('row-warn')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(reason)
										]));
							} else {
								return $elm$html$Html$text('');
							}
						}()
						])),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('btn btn-primary btn-sm'),
							$elm$html$Html$Attributes$disabled(!action.bh),
							$elm$html$Html$Events$onClick(
							A2($author$project$Main$ExecuteAction, locationId, action.bc))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('執行')
						]))
				]));
	});
var $author$project$Main$StartEvent = function (a) {
	return {$: 9, a: a};
};
var $author$project$Main$viewTriggerableEvent = F2(
	function (heroineId, ev) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('event-row')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('event-row-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class(
									'badge ' + $author$project$Main$badgeForType(ev.ae))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									$author$project$Contract$ViewModel$eventTypeLabel(ev.ae))
								])),
							A2(
							$elm$html$Html$strong,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(ev.z)
								]))
						])),
					$elm$core$List$isEmpty(ev.bY) ? $elm$html$Html$text('') : A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('revoke-warn')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(
							'⚠ 完成後將撤銷：' + A2(
								$elm$core$String$join,
								'、',
								A2(
									$elm$core$List$map,
									function ($) {
										return $.z;
									},
									ev.bY)))
						])),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('btn btn-romance btn-sm'),
							$elm$html$Html$Events$onClick(
							$author$project$Main$StartEvent(ev.v))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('開始事件')
						]))
				]));
	});
var $author$project$Main$viewPresentHeroine = function (present) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card heroine-card')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('card-title-row')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h3,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(present.e)
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('badge badge-trust')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								'信任 ' + $elm$core$String$fromInt(present.A))
							]))
					])),
				$elm$core$List$isEmpty(present.b5) ? A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('muted')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('此刻沒有可觸發的事件，可先查看傾心清單或從事常駐行動。')
					])) : A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('stack-sm')
					]),
				A2(
					$elm$core$List$map,
					$author$project$Main$viewTriggerableEvent(present.w),
					present.b5))
			]));
};
var $author$project$Main$BuyItem = F2(
	function (a, b) {
		return {$: 6, a: a, b: b};
	});
var $author$project$Main$viewShopItem = function (item) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card row-card')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('row-info')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('row-title')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(item.e),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('price-tag')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'¥' + $elm$core$String$fromInt(item.aB))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('row-desc')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(item.i)
							])),
						function () {
						var _v0 = item.ac;
						if (!_v0.$) {
							var limit = _v0.a;
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('row-meta')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'今日已用 ' + ($elm$core$String$fromInt(item.bp) + (' / ' + $elm$core$String$fromInt(limit))))
									]));
						} else {
							return $elm$html$Html$text('');
						}
					}(),
						function () {
						var _v1 = item.L;
						if (!_v1.$) {
							var reason = _v1.a;
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('row-warn')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(reason)
									]));
						} else {
							return $elm$html$Html$text('');
						}
					}()
					])),
				A2(
				$elm$html$Html$button,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('btn btn-outline btn-sm'),
						$elm$html$Html$Attributes$disabled(!item.bg),
						$elm$html$Html$Events$onClick(
						A2($author$project$Main$BuyItem, item.H, 1))
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('購買')
					]))
			]));
};
var $author$project$Main$viewLocationDetail = function (detail) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('panel')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-header')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('header-left')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn btn-ghost btn-sm'),
										$elm$html$Html$Events$onClick($author$project$Main$BackToMap)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('← 返回地圖')
									])),
								A2(
								$elm$html$Html$h2,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text(detail.bE)
									]))
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('detail-grid')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('detail-col')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$h3,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('section-title')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('常駐行動（消耗 1 格時間）')
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stack')
									]),
								A2(
									$elm$core$List$map,
									$author$project$Main$viewAction(detail.ay),
									detail.bd)),
								$elm$core$List$isEmpty(detail.ai) ? $elm$html$Html$text('') : A2(
								$elm$html$Html$div,
								_List_Nil,
								_List_fromArray(
									[
										A2(
										$elm$html$Html$h3,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('section-title')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('商店（不消耗時間格）')
											])),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stack')
											]),
										A2($elm$core$List$map, $author$project$Main$viewShopItem, detail.ai))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('detail-col')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$h3,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('section-title')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('在場角色與可觸發事件')
									])),
								$elm$core$List$isEmpty(detail.bQ) ? A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('card empty-note')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('此刻沒有攻略對象在場。')
									])) : A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stack')
									]),
								A2($elm$core$List$map, $author$project$Main$viewPresentHeroine, detail.bQ))
							]))
					]))
			]));
};
var $author$project$Main$OpenLocation = function (a) {
	return {$: 3, a: a};
};
var $author$project$Main$viewLocationCard = function (loc) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card location-card')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('card-title-row')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h3,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(loc.e)
							])),
						(loc.b4 > 0) ? A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('badge badge-event')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								'事件 ×' + $elm$core$String$fromInt(loc.b4))
							])) : $elm$html$Html$text('')
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('card-meta')
					]),
				_List_fromArray(
					[
						$elm$core$List$isEmpty(loc.bP) ? A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('muted')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('目前沒有人在場')
							])) : A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('heroine-tags')
							]),
						A2(
							$elm$core$List$map,
							function (n) {
								return A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('heroine-tag')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(n)
										]));
							},
							loc.bP)),
						loc.bx ? A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('badge badge-shop')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('商店')
							])) : $elm$html$Html$text('')
					])),
				A2(
				$elm$html$Html$button,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('btn btn-primary btn-sm'),
						$elm$html$Html$Events$onClick(
						$author$project$Main$OpenLocation(loc.ay))
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('進入地點')
					]))
			]));
};
var $author$project$Main$viewMap = function (locations) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('panel')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-header')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h2,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text('校園與街景')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('subtitle')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('選擇地點，查看在場角色、常駐行動與商店')
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('location-grid')
					]),
				A2($elm$core$List$map, $author$project$Main$viewLocationCard, locations))
			]));
};
var $elm$html$Html$h4 = _VirtualDom_node('h4');
var $elm$html$Html$p = _VirtualDom_node('p');
var $author$project$Main$viewProfile = function (profile) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card profile-card')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('card-title-row')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h3,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(profile.e)
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('badge badge-trust')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								'信任 ' + $elm$core$String$fromInt(profile.A))
							]))
					])),
				A2(
				$elm$html$Html$p,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('bio')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(profile.aH)
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('stage-tags')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class(
								'badge ' + (profile.bA ? 'badge-ready' : 'badge-muted'))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('破冰')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class(
								'badge ' + (profile.bu ? 'badge-ready' : 'badge-muted'))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('最終關係')
							])),
						profile.b8 ? A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('badge badge-danger')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('未消除的心結')
							])) : $elm$html$Html$text('')
					])),
				A2(
				$elm$html$Html$h4,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('intel-title')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(
						'已取得情報（' + ($elm$core$String$fromInt(
							$elm$core$List$length(profile.b6)) + '）'))
					])),
				$elm$core$List$isEmpty(profile.b6) ? A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('muted')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('尚無情報，可透過「打聽情報」或情報刊物取得。')
					])) : A2(
				$elm$html$Html$ul,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('intel-list')
					]),
				A2(
					$elm$core$List$map,
					function (intel) {
						return A2(
							$elm$html$Html$li,
							_List_Nil,
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('intel-cat')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(intel.ar + '：')
										])),
									$elm$html$Html$text(intel.aF)
								]));
					},
					profile.b6))
			]));
};
var $author$project$Main$viewProfiles = function (profiles) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('panel')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-header')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h2,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text('角色檔案')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('subtitle')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('所有角色的已取得情報與關係階段皆可隨時檢視')
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('profile-grid')
					]),
				A2($elm$core$List$map, $author$project$Main$viewProfile, profiles))
			]));
};
var $author$project$Main$viewBody = function (model) {
	var _v0 = model.m;
	switch (_v0.$) {
		case 0:
			var _v1 = model.t;
			switch (_v1) {
				case 0:
					return $author$project$Main$viewMap(
						$author$project$Contract$ViewModel$getMapLocations(model.c));
				case 1:
					return $author$project$Main$viewFocus(model.c);
				case 2:
					return $author$project$Main$viewProfiles(
						$author$project$Contract$ViewModel$getHeroineProfiles(model.c));
				default:
					return $author$project$Main$viewInventory(
						$author$project$Contract$ViewModel$getInventory(model.c));
			}
		case 1:
			var locationId = _v0.a;
			return $author$project$Main$viewLocationDetail(
				A2($author$project$Contract$ViewModel$getLocationDetail, model.c, locationId));
		case 2:
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('muted-center')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('對話進行中……')
							]))
					]));
		case 3:
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('muted-center')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('結算中……')
							]))
					]));
		default:
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('muted-center')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('三週結束')
							]))
					]));
	}
};
var $author$project$Main$AdvanceDialogue = {$: 12};
var $author$project$Main$SelectChoice = function (a) {
	return {$: 13, a: a};
};
var $author$project$Main$viewChoice = function (choice) {
	return A2(
		$elm$html$Html$button,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('choice-btn'),
				$elm$html$Html$Attributes$classList(
				_List_fromArray(
					[
						_Utils_Tuple2('locked', !choice.bD)
					])),
				$elm$html$Html$Attributes$disabled(!choice.bD),
				$elm$html$Html$Events$onClick(
				$author$project$Main$SelectChoice(choice.bk))
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$span,
				_List_Nil,
				_List_fromArray(
					[
						$elm$html$Html$text(choice.V)
					])),
				function () {
				var _v0 = choice.bF;
				if (!_v0.$) {
					var reason = _v0.a;
					return A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('lock-reason')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('🔒 ' + reason)
							]));
				} else {
					return $elm$html$Html$text('');
				}
			}()
			]));
};
var $author$project$Main$viewDialogue = F2(
	function (dialogue, mode) {
		var _v0 = _Utils_Tuple2(dialogue, mode);
		if ((!_v0.a.$) && (_v0.b.$ === 2)) {
			var d = _v0.a.a;
			var _v1 = _v0.b;
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('overlay')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('modal dialogue-modal')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('dialogue-header')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('dialogue-event')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(d.S)
											]))
									])),
								function () {
								var _v2 = d.a5;
								if (!_v2.$) {
									var speaker = _v2.a;
									return A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('speaker-row')
											]),
										_List_fromArray(
											[
												A2(
												$elm$html$Html$span,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('speaker-name')
													]),
												_List_fromArray(
													[
														$elm$html$Html$text(speaker)
													])),
												function () {
												var _v3 = d.aw;
												if (!_v3.$) {
													var expr = _v3.a;
													return A2(
														$elm$html$Html$span,
														_List_fromArray(
															[
																$elm$html$Html$Attributes$class('expr-tag')
															]),
														_List_fromArray(
															[
																$elm$html$Html$text(expr)
															]));
												} else {
													return $elm$html$Html$text('');
												}
											}(),
												function () {
												var _v4 = d.aD;
												if (!_v4.$) {
													var sfx = _v4.a;
													return A2(
														$elm$html$Html$span,
														_List_fromArray(
															[
																$elm$html$Html$Attributes$class('sfx-tag')
															]),
														_List_fromArray(
															[
																$elm$html$Html$text('♪ ' + sfx)
															]));
												} else {
													return $elm$html$Html$text('');
												}
											}()
											]));
								} else {
									return $elm$html$Html$text('');
								}
							}(),
								function () {
								var _v5 = d.aG;
								if (!_v5.$) {
									var t = _v5.a;
									return A2(
										$elm$html$Html$p,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('dialogue-text')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(t)
											]));
								} else {
									return $elm$html$Html$text('');
								}
							}(),
								function () {
								var _v6 = d.aW;
								if (!_v6) {
									return A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('modal-actions')
											]),
										_List_fromArray(
											[
												A2(
												$elm$html$Html$button,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('btn btn-primary'),
														$elm$html$Html$Events$onClick($author$project$Main$AdvanceDialogue)
													]),
												_List_fromArray(
													[
														$elm$html$Html$text('繼續 ▸')
													]))
											]));
								} else {
									return A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('choice-list')
											]),
										A2($elm$core$List$map, $author$project$Main$viewChoice, d.as));
								}
							}()
							]))
					]));
		} else {
			return $elm$html$Html$text('');
		}
	});
var $author$project$Main$RestartGame = {$: 15};
var $author$project$Main$endingInfo = function (ending) {
	switch (ending.$) {
		case 0:
			var profile = ending.a;
			return {i: '三週的每一次取捨，都在最後匯成同一個名字。你們牽起了手。', z: '戀人結局｜' + profile.e};
		case 1:
			var candidates = ending.a;
			return {
				i: '多人同時走進了彼此的心。請在「' + (A2(
					$elm$core$String$join,
					'、',
					A2(
						$elm$core$List$map,
						function ($) {
							return $.e;
						},
						candidates)) + '」之間，做出最後的選擇。'),
				z: '最終抉擇'
			};
		case 2:
			var heroines = ending.a;
			return {
				i: '你對「' + (A2(
					$elm$core$String$join,
					'、',
					A2(
						$elm$core$List$map,
						function ($) {
							return $.e;
						},
						heroines)) + '」都許下了排他承諾，三週的時間管理終於迎來代價。'),
				z: '修羅場・特殊結局'
			};
		case 3:
			var profile = ending.a;
			return {i: '與' + (profile.e + '的距離停在差一步的地方，帶著一點甘甜與遺憾。'), z: '友人・遺憾未滿'};
		case 4:
			var mStat = ending.a;
			return {
				i: function () {
					if (!mStat.$) {
						var stat = mStat.a;
						return '這三週你把自己磨得更亮了：「' + (stat + '」成為最明顯的收穫。');
					} else {
						return '這三週你累積了足以改變生活的底氣。';
					}
				}(),
				z: '個人成長結局'
			};
		default:
			return {i: '時間就這樣過去了，什麼都沒能抓牢，但也許下一次會不一樣。', z: '平淡的三週'};
	}
};
var $author$project$Main$endingProfiles = function (ending) {
	switch (ending.$) {
		case 0:
			var profile = ending.a;
			return _List_fromArray(
				[profile]);
		case 1:
			var candidates = ending.a;
			return candidates;
		case 2:
			var heroines = ending.a;
			return heroines;
		case 3:
			var profile = ending.a;
			return _List_fromArray(
				[profile]);
		case 4:
			return _List_Nil;
		default:
			return _List_Nil;
	}
};
var $author$project$Main$viewEndingProfile = function (profile) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('card ending-profile')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$strong,
				_List_Nil,
				_List_fromArray(
					[
						$elm$html$Html$text(profile.e)
					])),
				A2(
				$elm$html$Html$span,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('badge badge-trust')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(
						'信任 ' + $elm$core$String$fromInt(profile.A))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('muted')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(profile.aH)
					]))
			]));
};
var $author$project$Main$viewEnding = F2(
	function (ending, mode) {
		var _v0 = _Utils_Tuple2(ending, mode);
		if ((!_v0.a.$) && (_v0.b.$ === 4)) {
			var e = _v0.a.a;
			var _v1 = _v0.b;
			var profiles = $author$project$Main$endingProfiles(e);
			var info = $author$project$Main$endingInfo(e);
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('overlay')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('modal ending-modal')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('ending-kicker')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('第 21 天・夜晚')
									])),
								A2(
								$elm$html$Html$h2,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('ending-title')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(info.z)
									])),
								A2(
								$elm$html$Html$p,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('ending-desc')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(info.i)
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stack-sm')
									]),
								A2($elm$core$List$map, $author$project$Main$viewEndingProfile, profiles)),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('modal-actions')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$button,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('btn btn-primary'),
												$elm$html$Html$Events$onClick($author$project$Main$RestartGame)
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('重新開始三週')
											]))
									]))
							]))
					]));
		} else {
			return $elm$html$Html$text('');
		}
	});
var $elm$virtual_dom$VirtualDom$style = _VirtualDom_style;
var $elm$html$Html$Attributes$style = $elm$virtual_dom$VirtualDom$style;
var $author$project$Main$viewHud = function (hud) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('hud')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('hud-top')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('hud-brand')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('brand-mark')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('✿')
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('brand-title')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('三週物語')
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('hud-time')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('pill pill-day')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'第 ' + ($elm$core$String$fromInt(hud.ad) + (' / ' + ($elm$core$String$fromInt(hud.ag) + ' 天'))))
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('pill pill-slot')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(hud.b$)
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('pill pill-weather')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										hud.ca + ('・傍晚降雨 ' + ($elm$core$String$fromInt(hud.aM) + '%')))
									])),
								hud.aO ? A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('pill pill-holiday')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('假日')
									])) : A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('pill pill-weekday')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('平日')
									]))
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('hud-resources')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('stamina-block')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('resource-label')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'體力 ' + ($elm$core$String$fromInt(hud.X) + (' / ' + $elm$core$String$fromInt(hud.ah))))
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stamina-track')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stamina-fill'),
												A2(
												$elm$html$Html$Attributes$style,
												'width',
												$elm$core$String$fromInt(((hud.X * 100) / hud.ah) | 0) + '%')
											]),
										_List_Nil)
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stamina-hint')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('跨日睡眠固定 +65，不回滿')
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('resource-chip')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-label')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('金錢')
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-value money')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'¥' + $elm$core$String$fromInt(hud.aA))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('resource-chip')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-label')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('知性')
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-value')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										$elm$core$String$fromInt(hud.Y.aN))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('resource-chip')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-label')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('體格')
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-value')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										$elm$core$String$fromInt(hud.Y.aY))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('resource-chip')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-label')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('魅力')
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('chip-value')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										$elm$core$String$fromInt(hud.Y.aJ))
									]))
							]))
					]))
			]));
};
var $author$project$Main$FocusTab = 1;
var $author$project$Main$InventoryTab = 3;
var $author$project$Main$ProfileTab = 2;
var $author$project$Main$SwitchTab = function (a) {
	return {$: 2, a: a};
};
var $author$project$Main$navButton = F3(
	function (tab, label, activeTab) {
		return A2(
			$elm$html$Html$button,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('nav-btn'),
					$elm$html$Html$Attributes$classList(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'active',
							_Utils_eq(tab, activeTab))
						])),
					$elm$html$Html$Events$onClick(
					$author$project$Main$SwitchTab(tab))
				]),
			_List_fromArray(
				[
					$elm$html$Html$text(label)
				]));
	});
var $author$project$Main$viewNav = function (model) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('nav')
			]),
		_List_fromArray(
			[
				A3($author$project$Main$navButton, 0, '地圖', model.t),
				A3($author$project$Main$navButton, 1, '傾心清單', model.t),
				A3($author$project$Main$navButton, 2, '角色檔案', model.t),
				A3($author$project$Main$navButton, 3, '背包', model.t)
			]));
};
var $author$project$Main$CancelRevoke = {$: 11};
var $author$project$Main$ConfirmRevoke = {$: 10};
var $author$project$Main$viewRevokePrompt = function (prompt) {
	if (prompt.$ === 1) {
		return $elm$html$Html$text('');
	} else {
		var promptData = prompt.a;
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('overlay')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('modal modal-sm')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$h3,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('撤銷警告')
								])),
							A2(
							$elm$html$Html$p,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(promptData.a)
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('modal-actions')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('btn btn-ghost'),
											$elm$html$Html$Events$onClick($author$project$Main$CancelRevoke)
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('先去處理主動事件')
										])),
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('btn btn-danger'),
											$elm$html$Html$Events$onClick($author$project$Main$ConfirmRevoke)
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('確定繼續')
										]))
								]))
						]))
				]));
	}
};
var $author$project$Main$AcknowledgeSettlement = {$: 14};
var $author$project$Main$settlementStat = F2(
	function (label, delta) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('settlement-stat')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('settlement-label')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(label)
						])),
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class(
							(delta >= 0) ? 'delta-plus' : 'delta-minus')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(
							$author$project$Main$signed(delta))
						]))
				]));
	});
var $author$project$Main$viewSettlement = F2(
	function (settlement, mode) {
		var _v0 = _Utils_Tuple2(settlement, mode);
		if ((!_v0.a.$) && (_v0.b.$ === 3)) {
			var s = _v0.a.a;
			var _v1 = _v0.b;
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('overlay')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('modal modal-sm')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$h3,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('事件結算')
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-title')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(s.S)
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-grid')
									]),
								_List_fromArray(
									[
										A2($author$project$Main$settlementStat, '信任度', s.a9),
										A2($author$project$Main$settlementStat, '體力', s.J)
									])),
								$elm$core$List$isEmpty(s.aK) ? $elm$html$Html$text('') : A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-line')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'消耗道具：' + A2($elm$core$String$join, '、', s.aK))
									])),
								$elm$core$List$isEmpty(s.ba) ? $elm$html$Html$text('') : A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-block')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('settlement-label')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('取得情報')
											])),
										A2(
										$elm$html$Html$ul,
										_List_Nil,
										A2(
											$elm$core$List$map,
											function (i) {
												return A2(
													$elm$html$Html$li,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text(i)
														]));
											},
											s.ba))
									])),
								$elm$core$List$isEmpty(s.a0) ? $elm$html$Html$text('') : A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-warn')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'已撤銷事件：' + A2($elm$core$String$join, '、', s.a0))
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('modal-actions')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$button,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('btn btn-primary'),
												$elm$html$Html$Events$onClick($author$project$Main$AcknowledgeSettlement)
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('確認')
											]))
									]))
							]))
					]));
		} else {
			return $elm$html$Html$text('');
		}
	});
var $author$project$Main$ClearToast = {$: 16};
var $author$project$Main$viewToast = function (toast) {
	if (toast.$ === 1) {
		return $elm$html$Html$text('');
	} else {
		var message = toast.a;
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('toast')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$span,
					_List_Nil,
					_List_fromArray(
						[
							$elm$html$Html$text(message)
						])),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('toast-close'),
							$elm$html$Html$Events$onClick($author$project$Main$ClearToast)
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('✕')
						]))
				]));
	}
};
var $author$project$Main$view = function (model) {
	var hud = $author$project$Contract$ViewModel$getHudState(model.c);
	return {
		ci: _List_fromArray(
			[
				A3(
				$elm$html$Html$node,
				'style',
				_List_Nil,
				_List_fromArray(
					[
						$elm$html$Html$text($author$project$Main$styles)
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('app')
					]),
				_List_fromArray(
					[
						$author$project$Main$viewHud(hud),
						$author$project$Main$viewNav(model),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('content')
							]),
						_List_fromArray(
							[
								$author$project$Main$viewBody(model)
							])),
						$author$project$Main$viewToast(model.d),
						$author$project$Main$viewRevokePrompt(model.n),
						A2(
						$author$project$Main$viewDialogue,
						$author$project$Contract$ViewModel$getCurrentDialogueState(model.c),
						model.m),
						A2(
						$author$project$Main$viewSettlement,
						$author$project$Contract$ViewModel$getLastEventSettlement(model.c),
						model.m),
						A2(
						$author$project$Main$viewEnding,
						$author$project$Contract$ViewModel$getEndingResult(model.c),
						model.m)
					]))
			]),
		z: '三週物語｜戀愛文字時間管理'
	};
};
var $author$project$Main$main = $elm$browser$Browser$application(
	{cz: $author$project$Main$init, cC: $author$project$Main$UrlChanged, cD: $author$project$Main$LinkClicked, cM: $author$project$Main$subscriptions, cP: $author$project$Main$update, cQ: $author$project$Main$view});
_Platform_export({'Main':{'init':$author$project$Main$main(
	$elm$json$Json$Decode$succeed(0))(0)}});}(this));