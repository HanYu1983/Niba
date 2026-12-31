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
	if (region.aE.U === region.aR.U)
	{
		return 'on line ' + region.aE.U;
	}
	return 'on lines ' + region.aE.U + ' through ' + region.aR.U;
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
		impl.bK,
		impl.b5,
		impl.b3,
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
		x: func(record.x),
		aF: record.aF,
		aA: record.aA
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
		var message = !tag ? value : tag < 3 ? value.a : value.x;
		var stopPropagation = tag == 1 ? value.b : tag == 3 && value.aF;
		var currentEventNode = (
			stopPropagation && event.stopPropagation(),
			(tag == 2 ? value.b : tag == 3 && value.aA) && event.preventDefault(),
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
		impl.bK,
		impl.b5,
		impl.b3,
		function(sendToApp, initialModel) {
			var view = impl.b7;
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
		impl.bK,
		impl.b5,
		impl.b3,
		function(sendToApp, initialModel) {
			var divertHrefToApp = impl.aC && impl.aC(sendToApp)
			var view = impl.b7;
			var title = _VirtualDom_doc.title;
			var bodyNode = _VirtualDom_doc.body;
			var currNode = _VirtualDom_virtualize(bodyNode);
			return _Browser_makeAnimator(initialModel, function(model)
			{
				_VirtualDom_divertHrefToApp = divertHrefToApp;
				var doc = view(model);
				var nextNode = _VirtualDom_node('body')(_List_Nil)(doc.bA);
				var patches = _VirtualDom_diff(currNode, nextNode);
				bodyNode = _VirtualDom_applyPatches(bodyNode, currNode, patches, sendToApp);
				currNode = nextNode;
				_VirtualDom_divertHrefToApp = 0;
				(title !== doc.ad) && (_VirtualDom_doc.title = title = doc.ad);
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
	var onUrlChange = impl.bU;
	var onUrlRequest = impl.bV;
	var key = function() { key.a(onUrlChange(_Browser_getUrl())); };

	return _Browser_document({
		aC: function(sendToApp)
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
							&& curr.ba === next.ba
							&& curr.aX === next.aX
							&& curr.a7.a === next.a7.a
						)
							? $elm$browser$Browser$Internal(next)
							: $elm$browser$Browser$External(href)
					));
				}
			});
		},
		bK: function(flags)
		{
			return A3(impl.bK, flags, _Browser_getUrl(), key);
		},
		b7: impl.b7,
		b5: impl.b5,
		b3: impl.b3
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
		? { bI: 'hidden', bB: 'visibilitychange' }
		:
	(typeof _VirtualDom_doc.mozHidden !== 'undefined')
		? { bI: 'mozHidden', bB: 'mozvisibilitychange' }
		:
	(typeof _VirtualDom_doc.msHidden !== 'undefined')
		? { bI: 'msHidden', bB: 'msvisibilitychange' }
		:
	(typeof _VirtualDom_doc.webkitHidden !== 'undefined')
		? { bI: 'webkitHidden', bB: 'webkitvisibilitychange' }
		: { bI: 'hidden', bB: 'visibilitychange' };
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
		bj: _Browser_getScene(),
		bq: {
			bs: _Browser_window.pageXOffset,
			bt: _Browser_window.pageYOffset,
			br: _Browser_doc.documentElement.clientWidth,
			aW: _Browser_doc.documentElement.clientHeight
		}
	};
}

function _Browser_getScene()
{
	var body = _Browser_doc.body;
	var elem = _Browser_doc.documentElement;
	return {
		br: Math.max(body.scrollWidth, body.offsetWidth, elem.scrollWidth, elem.offsetWidth, elem.clientWidth),
		aW: Math.max(body.scrollHeight, body.offsetHeight, elem.scrollHeight, elem.offsetHeight, elem.clientHeight)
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
			bj: {
				br: node.scrollWidth,
				aW: node.scrollHeight
			},
			bq: {
				bs: node.scrollLeft,
				bt: node.scrollTop,
				br: node.clientWidth,
				aW: node.clientHeight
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
			bj: _Browser_getScene(),
			bq: {
				bs: x,
				bt: y,
				br: _Browser_doc.documentElement.clientWidth,
				aW: _Browser_doc.documentElement.clientHeight
			},
			bE: {
				bs: x + rect.left,
				bt: y + rect.top,
				br: rect.width,
				aW: rect.height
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



var _Bitwise_and = F2(function(a, b)
{
	return a & b;
});

var _Bitwise_or = F2(function(a, b)
{
	return a | b;
});

var _Bitwise_xor = F2(function(a, b)
{
	return a ^ b;
});

function _Bitwise_complement(a)
{
	return ~a;
};

var _Bitwise_shiftLeftBy = F2(function(offset, a)
{
	return a << offset;
});

var _Bitwise_shiftRightBy = F2(function(offset, a)
{
	return a >> offset;
});

var _Bitwise_shiftRightZfBy = F2(function(offset, a)
{
	return a >>> offset;
});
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
				$elm$core$Elm$JsArray$length(builder.i),
				$elm$core$Array$shiftStep,
				$elm$core$Elm$JsArray$empty,
				builder.i);
		} else {
			var treeLen = builder.f * $elm$core$Array$branchFactor;
			var depth = $elm$core$Basics$floor(
				A2($elm$core$Basics$logBase, $elm$core$Array$branchFactor, treeLen - 1));
			var correctNodeList = reverseNodeList ? $elm$core$List$reverse(builder.j) : builder.j;
			var tree = A2($elm$core$Array$treeFromBuilder, correctNodeList, builder.f);
			return A4(
				$elm$core$Array$Array_elm_builtin,
				$elm$core$Elm$JsArray$length(builder.i) + treeLen,
				A2($elm$core$Basics$max, 5, depth * $elm$core$Array$shiftStep),
				tree,
				builder.i);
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
					{j: nodeList, f: (len / $elm$core$Array$branchFactor) | 0, i: tail});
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
		return {aV: fragment, aX: host, a5: path, a7: port_, ba: protocol, bb: query};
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
var $elm$browser$Browser$element = _Browser_element;
var $author$project$Sample$sampleReferences = _List_fromArray(
	[
		{aY: 'ref_shen', bT: '沈惟德', Y: 'Centered studio head-and-neck portrait of a 32-year-old East Asian man with short neat black hair, sharp calm eyes, light stubble, wearing a crisp white shirt, neutral expression', bd: 'character'},
		{aY: 'ref_lin', bT: '林曉晴', Y: 'Centered studio head-and-neck portrait of a 29-year-old East Asian woman with shoulder-length dark brown hair, soft features, wearing a beige trench coat, calm gaze', bd: 'character'},
		{aY: 'ref_office', bT: '深夜辦公室', Y: 'Dimly lit modern office at night, wooden desk, leather chair, filing cabinet, cool moonlight through half-open blinds, warm desk lamp', bd: 'env'},
		{aY: 'ref_voice_shen', bT: '沈惟德聲線', Y: 'Deep calm male Mandarin voice, measured pace, low volume', bd: 'audio'},
		{aY: 'ref_voice_lin', bT: '林曉晴聲線', Y: 'Clear gentle female Mandarin voice, slightly breathless, close-mic phone quality', bd: 'audio'}
	]);
var $author$project$Types$emptySlot = {bv: 0, aK: _List_Nil, au: '', bH: '', al: 'empty', bM: 'zh', V: '', bQ: '', bW: '', bm: '', P: '', ab: ''};
var $author$project$Sample$attr = function (en) {
	return _Utils_update(
		$author$project$Types$emptySlot,
		{au: en, al: 'attr'});
};
var $author$project$Sample$ent = F3(
	function (en, lojban, attrs) {
		return _Utils_update(
			$author$project$Types$emptySlot,
			{aK: attrs, au: en, al: 'entity', V: lojban});
	});
var $author$project$Sample$entOp = F4(
	function (en, lojban, attrs, op) {
		return _Utils_update(
			$author$project$Types$emptySlot,
			{aK: attrs, au: en, al: 'entity', V: lojban, bW: op});
	});
var $elm$core$Dict$RBEmpty_elm_builtin = {$: -2};
var $elm$core$Dict$empty = $elm$core$Dict$RBEmpty_elm_builtin;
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
var $author$project$Sample$quo = F2(
	function (text, lang) {
		return _Utils_update(
			$author$project$Types$emptySlot,
			{al: 'quote', bM: lang, ab: text});
	});
var $author$project$Sample$refS = function (target) {
	return _Utils_update(
		$author$project$Types$emptySlot,
		{al: 'ref', P: target});
};
var $author$project$Sample$rsi = F3(
	function (fromBeat, actionIndex, slot) {
		return _Utils_update(
			$author$project$Types$emptySlot,
			{bv: actionIndex, bH: fromBeat, al: 'ref_slot', bm: slot});
	});
var $author$project$Sample$slots = $elm$core$Dict$fromList;
var $author$project$Sample$shot03 = {
	by: {aI: 'Taiwanese Mandarin accent', bR: 12, bS: 'Low suspenseful synth drone', b$: 'Quiet late-night office ambience, distant city hum, soft clock ticking'},
	ar: _List_fromArray(
		[
			{
			ah: _List_fromArray(
				[
					{
					aN: '',
					aB: 'sanli',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1'))
							]))
				},
					{
					aN: 'gi\'e',
					aB: 'lebna',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1')),
								_Utils_Tuple2(
								'x2',
								A3(
									$author$project$Sample$ent,
									'dark grey suit jacket',
									'grusi kosta',
									_List_fromArray(
										['draped over the chair back']))),
								_Utils_Tuple2(
								'x3',
								A3($author$project$Sample$ent, 'chair back', 'stizu', _List_Nil))
							]))
				}
				]),
			bx: $elm$core$Maybe$Nothing,
			bz: 'beat_1',
			as: {bG: 'Medium shot', a0: 'static'},
			bO: false,
			bP: $elm$core$Maybe$Just('subject_2'),
			a4: $elm$core$Maybe$Just(
				{bh: 'visible on-screen text', ab: '第二章 深夜辦公室'}),
			b1: _List_Nil,
			b4: '00:00-00:03'
		},
			{
			ah: _List_fromArray(
				[
					{
					aN: '',
					aB: 'dasni',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1')),
								_Utils_Tuple2(
								'x2',
								A3($author$project$Sample$rsi, 'beat_1', 1, 'x2')),
								_Utils_Tuple2(
								'x3',
								A3($author$project$Sample$ent, 'crisp white shirt', 'blabi creka', _List_Nil))
							]))
				}
				]),
			bx: $elm$core$Maybe$Nothing,
			bz: 'beat_2',
			as: {bG: 'Medium close-up', a0: 'slow push-in'},
			bO: false,
			bP: $elm$core$Maybe$Just('subject_2'),
			a4: $elm$core$Maybe$Nothing,
			b1: _List_fromArray(
				[
					{aT: 'wardrobe', P: 'subject_1', b6: 'dark grey suit jacket over crisp white shirt'},
					{aT: 'chair_state', P: 'subject_2', b6: 'empty chair back'}
				]),
			b4: '00:03-00:07'
		},
			{
			ah: _List_fromArray(
				[
					{
					aN: '',
					aB: 'tavla',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1')),
								_Utils_Tuple2(
								'x2',
								A2($author$project$Sample$quo, '別急著走，把抽屜裡的東西留下。', 'zh')),
								_Utils_Tuple2(
								'x4',
								$author$project$Sample$attr('calm, decisive tone'))
							]))
				},
					{
					aN: 'ba',
					aB: 'kargau',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1')),
								_Utils_Tuple2(
								'x2',
								A4($author$project$Sample$entOp, 'wooden desk drawer', 'loldi', _List_Nil, 'open')),
								_Utils_Tuple2(
								'x3',
								$author$project$Sample$attr('decisive pull'))
							]))
				}
				]),
			bx: $elm$core$Maybe$Just(
				{b0: 'subject_1', b8: 'audio_1'}),
			bz: 'beat_3',
			as: {bG: 'Close-up', a0: 'static'},
			bO: false,
			bP: $elm$core$Maybe$Just('subject_2'),
			a4: $elm$core$Maybe$Nothing,
			b1: _List_fromArray(
				[
					{aT: 'drawer_state', P: 'subject_2', b6: 'open'}
				]),
			b4: '00:07-00:12'
		}
		]),
	bD: 12,
	aw: {aM: 'no subtitles or overlays.', bN: 'warm desk lamp mixed with cool moonlight', b2: '35mm realistic film still, shallow depth of field'},
	bL: $elm$core$Dict$fromList(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'subject_1',
				$elm$core$Dict$fromList(
					_List_fromArray(
						[
							_Utils_Tuple2('wardrobe', 'crisp white shirt, dark trousers'),
							_Utils_Tuple2('prop_in_hand', 'none')
						]))),
				_Utils_Tuple2(
				'subject_2',
				$elm$core$Dict$fromList(
					_List_fromArray(
						[
							_Utils_Tuple2('drawer_state', 'closed'),
							_Utils_Tuple2('chair_state', 'suit jacket draped over the chair back')
						])))
			])),
	be: _List_fromArray(
		[
			_Utils_Tuple2('subject_1', 'ref_shen'),
			_Utils_Tuple2('subject_2', 'ref_office'),
			_Utils_Tuple2('audio_1', 'ref_voice_shen')
		]),
	bl: 'ch02_s04_shot_03'
};
var $author$project$Sample$shot04 = {
	by: {aI: 'Taiwanese Mandarin accent', bR: 8, bS: 'Tense low strings, slow pulse', b$: 'Late-night street noise through glass, faint phone line static'},
	ar: _List_fromArray(
		[
			{
			ah: _List_fromArray(
				[
					{
					aN: '',
					aB: 'tavla',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1')),
								_Utils_Tuple2(
								'x2',
								A2($author$project$Sample$quo, '我在樓下了，你還在裡面嗎？', 'zh')),
								_Utils_Tuple2(
								'x3',
								A3($author$project$Sample$ent, 'phone receiver', 'fon', _List_Nil)),
								_Utils_Tuple2(
								'x4',
								$author$project$Sample$attr('soft, urgent whisper'))
							]))
				}
				]),
			bx: $elm$core$Maybe$Just(
				{b0: 'subject_1', b8: 'audio_1'}),
			bz: 'beat_1',
			as: {bG: 'Medium shot', a0: 'static'},
			bO: false,
			bP: $elm$core$Maybe$Just('subject_2'),
			a4: $elm$core$Maybe$Nothing,
			b1: _List_Nil,
			b4: '00:00-00:04'
		},
			{
			ah: _List_fromArray(
				[
					{
					aN: '',
					aB: 'tirna',
					_: $author$project$Sample$slots(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'x1',
								$author$project$Sample$refS('subject_1')),
								_Utils_Tuple2(
								'x2',
								A2($author$project$Sample$quo, '……你終於來了。', 'zh'))
							]))
				}
				]),
			bx: $elm$core$Maybe$Just(
				{b0: 'subject_1', b8: 'audio_1'}),
			bz: 'beat_2',
			as: {bG: 'Close-up', a0: 'slow push-in'},
			bO: true,
			bP: $elm$core$Maybe$Just('subject_2'),
			a4: $elm$core$Maybe$Nothing,
			b1: _List_Nil,
			b4: '00:04-00:08'
		}
		]),
	bD: 8,
	aw: {aM: 'no subtitles or overlays.', bN: 'cool phone glow on face, warm lamp in background', b2: '35mm realistic film still, shallow depth of field'},
	bL: $elm$core$Dict$fromList(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'subject_1',
				$elm$core$Dict$fromList(
					_List_fromArray(
						[
							_Utils_Tuple2('wardrobe', 'beige trench coat'),
							_Utils_Tuple2('prop_in_hand', 'phone held to ear')
						]))),
				_Utils_Tuple2(
				'subject_2',
				$elm$core$Dict$fromList(
					_List_fromArray(
						[
							_Utils_Tuple2('drawer_state', 'open')
						])))
			])),
	be: _List_fromArray(
		[
			_Utils_Tuple2('subject_1', 'ref_lin'),
			_Utils_Tuple2('subject_2', 'ref_office'),
			_Utils_Tuple2('audio_1', 'ref_voice_lin')
		]),
	bl: 'ch02_s04_shot_04'
};
var $author$project$Sample$defaultProject = {
	bY: $author$project$Sample$sampleReferences,
	b_: _List_fromArray(
		[$author$project$Sample$shot03, $author$project$Sample$shot04]),
	ad: '深夜辦公室・第二章'
};
var $elm$core$List$head = function (list) {
	if (list.b) {
		var x = list.a;
		var xs = list.b;
		return $elm$core$Maybe$Just(x);
	} else {
		return $elm$core$Maybe$Nothing;
	}
};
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
var $elm$json$Json$Encode$null = _Json_encodeNull;
var $author$project$Main$requestLocal = _Platform_outgoingPort(
	'requestLocal',
	function ($) {
		return $elm$json$Json$Encode$null;
	});
var $elm$core$Maybe$withDefault = F2(
	function (_default, maybe) {
		if (!maybe.$) {
			var value = maybe.a;
			return value;
		} else {
			return _default;
		}
	});
var $author$project$Main$init = function (_v0) {
	var project = $author$project$Sample$defaultProject;
	var firstId = A2(
		$elm$core$Maybe$withDefault,
		'',
		A2(
			$elm$core$Maybe$map,
			function ($) {
				return $.bl;
			},
			$elm$core$List$head(project.b_)));
	return _Utils_Tuple2(
		{e: '', C: '', q: '', L: 'assets', D: '', a: project, Z: 'prompt', h: firstId, z: false},
		$author$project$Main$requestLocal(0));
};
var $author$project$Main$FileLoaded = function (a) {
	return {$: 19, a: a};
};
var $author$project$Main$LocalLoaded = function (a) {
	return {$: 20, a: a};
};
var $elm$core$Platform$Sub$batch = _Platform_batch;
var $elm$json$Json$Decode$string = _Json_decodeString;
var $author$project$Main$fileLoaded = _Platform_incomingPort('fileLoaded', $elm$json$Json$Decode$string);
var $author$project$Main$localLoaded = _Platform_incomingPort('localLoaded', $elm$json$Json$Decode$string);
var $author$project$Main$subscriptions = function (_v0) {
	return $elm$core$Platform$Sub$batch(
		_List_fromArray(
			[
				$author$project$Main$localLoaded($author$project$Main$LocalLoaded),
				$author$project$Main$fileLoaded($author$project$Main$FileLoaded)
			]));
};
var $elm$core$Platform$Cmd$batch = _Platform_batch;
var $elm$core$Basics$composeL = F3(
	function (g, f, x) {
		return g(
			f(x));
	});
var $elm$json$Json$Encode$bool = _Json_wrap;
var $elm$json$Json$Encode$float = _Json_wrap;
var $elm$json$Json$Encode$list = F2(
	function (func, entries) {
		return _Json_wrap(
			A3(
				$elm$core$List$foldl,
				_Json_addEntry(func),
				_Json_emptyArray(0),
				entries));
	});
var $elm$json$Json$Encode$object = function (pairs) {
	return _Json_wrap(
		A3(
			$elm$core$List$foldl,
			F2(
				function (_v0, obj) {
					var k = _v0.a;
					var v = _v0.b;
					return A3(_Json_addField, k, v, obj);
				}),
			_Json_emptyObject(0),
			pairs));
};
var $elm$json$Json$Encode$string = _Json_wrap;
var $author$project$JsonUtil$toValue = function (j) {
	switch (j.$) {
		case 0:
			var s = j.a;
			return $elm$json$Json$Encode$string(s);
		case 1:
			var n = j.a;
			return $elm$json$Json$Encode$float(n);
		case 2:
			var b = j.a;
			return $elm$json$Json$Encode$bool(b);
		case 3:
			return $elm$json$Json$Encode$null;
		case 4:
			var xs = j.a;
			return A2($elm$json$Json$Encode$list, $author$project$JsonUtil$toValue, xs);
		default:
			var pairs = j.a;
			return $elm$json$Json$Encode$object(
				A2(
					$elm$core$List$map,
					function (_v1) {
						var k = _v1.a;
						var v = _v1.b;
						return _Utils_Tuple2(
							k,
							$author$project$JsonUtil$toValue(v));
					},
					pairs));
	}
};
var $author$project$JsonUtil$encodeCompact = A2(
	$elm$core$Basics$composeL,
	$elm$json$Json$Encode$encode(0),
	$author$project$JsonUtil$toValue);
var $author$project$JsonUtil$JArr = function (a) {
	return {$: 4, a: a};
};
var $author$project$JsonUtil$JObj = function (a) {
	return {$: 5, a: a};
};
var $author$project$JsonUtil$JStr = function (a) {
	return {$: 0, a: a};
};
var $author$project$Types$encodeReferenceJ = function (r) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'id',
				$author$project$JsonUtil$JStr(r.aY)),
				_Utils_Tuple2(
				'type',
				$author$project$JsonUtil$JStr(r.bd)),
				_Utils_Tuple2(
				'name',
				$author$project$JsonUtil$JStr(r.bT)),
				_Utils_Tuple2(
				'prompt',
				$author$project$JsonUtil$JStr(r.Y))
			]));
};
var $author$project$JsonUtil$JNum = function (a) {
	return {$: 1, a: a};
};
var $author$project$JsonUtil$JBool = function (a) {
	return {$: 2, a: a};
};
var $elm$core$List$isEmpty = function (xs) {
	if (!xs.b) {
		return true;
	} else {
		return false;
	}
};
var $author$project$Types$encodeSlotJ = function (s) {
	var extras = _Utils_ap(
		$elm$core$String$isEmpty(s.bQ) ? _List_Nil : _List_fromArray(
			[
				_Utils_Tuple2(
				'motion',
				$author$project$JsonUtil$JStr(s.bQ))
			]),
		$elm$core$String$isEmpty(s.bW) ? _List_Nil : _List_fromArray(
			[
				_Utils_Tuple2(
				'op',
				$author$project$JsonUtil$JStr(s.bW))
			]));
	var _v0 = s.al;
	switch (_v0) {
		case 'ref':
			return $author$project$JsonUtil$JObj(
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'type',
							$author$project$JsonUtil$JStr('ref')),
							_Utils_Tuple2(
							'target',
							$author$project$JsonUtil$JStr(s.P))
						]),
					extras));
		case 'ref_slot':
			return $author$project$JsonUtil$JObj(
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'type',
							$author$project$JsonUtil$JStr('ref_slot')),
							_Utils_Tuple2(
							'from_beat',
							$author$project$JsonUtil$JStr(s.bH)),
							_Utils_Tuple2(
							'action_index',
							$author$project$JsonUtil$JNum(s.bv)),
							_Utils_Tuple2(
							'slot',
							$author$project$JsonUtil$JStr(s.bm))
						]),
					extras));
		case 'quote':
			return $author$project$JsonUtil$JObj(
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'type',
							$author$project$JsonUtil$JStr('quote')),
							_Utils_Tuple2(
							'text',
							$author$project$JsonUtil$JStr(s.ab)),
							_Utils_Tuple2(
							'lang',
							$author$project$JsonUtil$JStr(s.bM))
						]),
					extras));
		case 'attr':
			return $author$project$JsonUtil$JObj(
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'type',
							$author$project$JsonUtil$JStr('attr')),
							_Utils_Tuple2(
							'en',
							$author$project$JsonUtil$JStr(s.au))
						]),
					extras));
		case 'entity':
			return $author$project$JsonUtil$JObj(
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'type',
							$author$project$JsonUtil$JStr('entity')),
							_Utils_Tuple2(
							'en',
							$author$project$JsonUtil$JStr(s.au)),
							_Utils_Tuple2(
							'lojban',
							$author$project$JsonUtil$JStr(s.V))
						]),
					_Utils_ap(
						$elm$core$List$isEmpty(s.aK) ? _List_Nil : _List_fromArray(
							[
								_Utils_Tuple2(
								'attrs',
								$author$project$JsonUtil$JArr(
									A2($elm$core$List$map, $author$project$JsonUtil$JStr, s.aK)))
							]),
						extras)));
		default:
			return $author$project$JsonUtil$JObj(
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'type',
							$author$project$JsonUtil$JStr('empty'))
						]),
					extras));
	}
};
var $author$project$Types$encodeActionJ = function (a) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'selbri',
				$author$project$JsonUtil$JStr(a.aB)),
				_Utils_Tuple2(
				'connector',
				$author$project$JsonUtil$JStr(a.aN)),
				_Utils_Tuple2(
				'slots',
				$author$project$JsonUtil$JObj(
					A2(
						$elm$core$List$map,
						function (_v0) {
							var k = _v0.a;
							var v = _v0.b;
							return _Utils_Tuple2(
								k,
								$author$project$Types$encodeSlotJ(v));
						},
						$elm$core$Dict$toList(a._))))
			]));
};
var $author$project$Types$encodeAudioBindingJ = function (ab) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'speaker_ref',
				$author$project$JsonUtil$JStr(ab.b0)),
				_Utils_Tuple2(
				'voice_ref',
				$author$project$JsonUtil$JStr(ab.b8))
			]));
};
var $author$project$Types$encodeCameraJ = function (c) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'framing',
				$author$project$JsonUtil$JStr(c.bG)),
				_Utils_Tuple2(
				'movement',
				$author$project$JsonUtil$JStr(c.a0))
			]));
};
var $author$project$Types$encodeOnScreenTextJ = function (ost) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'text',
				$author$project$JsonUtil$JStr(ost.ab)),
				_Utils_Tuple2(
				'render_mode',
				$author$project$JsonUtil$JStr(ost.bh))
			]));
};
var $author$project$Types$encodeStateEffectJ = function (eff) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'target',
				$author$project$JsonUtil$JStr(eff.P)),
				_Utils_Tuple2(
				'field',
				$author$project$JsonUtil$JStr(eff.aT)),
				_Utils_Tuple2(
				'value',
				$author$project$JsonUtil$JStr(eff.b6))
			]));
};
var $author$project$Types$maybePair = F2(
	function (key, mv) {
		if (!mv.$) {
			var v = mv.a;
			return _List_fromArray(
				[
					_Utils_Tuple2(key, v)
				]);
		} else {
			return _List_Nil;
		}
	});
var $author$project$Types$encodeBeatJ = function (b) {
	return $author$project$JsonUtil$JObj(
		_Utils_ap(
			_List_fromArray(
				[
					_Utils_Tuple2(
					'beat_id',
					$author$project$JsonUtil$JStr(b.bz)),
					_Utils_Tuple2(
					'time_range',
					$author$project$JsonUtil$JStr(b.b4)),
					_Utils_Tuple2(
					'camera',
					$author$project$Types$encodeCameraJ(b.as))
				]),
			_Utils_ap(
				A2(
					$author$project$Types$maybePair,
					'location_ref',
					A2($elm$core$Maybe$map, $author$project$JsonUtil$JStr, b.bP)),
				_Utils_ap(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'actions',
							$author$project$JsonUtil$JArr(
								A2($elm$core$List$map, $author$project$Types$encodeActionJ, b.ah)))
						]),
					_Utils_ap(
						A2(
							$author$project$Types$maybePair,
							'audio_binding',
							A2($elm$core$Maybe$map, $author$project$Types$encodeAudioBindingJ, b.bx)),
						_Utils_ap(
							A2(
								$author$project$Types$maybePair,
								'on_screen_text',
								A2($elm$core$Maybe$map, $author$project$Types$encodeOnScreenTextJ, b.a4)),
							_List_fromArray(
								[
									_Utils_Tuple2(
									'lips_closed',
									$author$project$JsonUtil$JBool(b.bO)),
									_Utils_Tuple2(
									'state_effects',
									$author$project$JsonUtil$JArr(
										A2($elm$core$List$map, $author$project$Types$encodeStateEffectJ, b.b1)))
								])))))));
};
var $author$project$Types$encodeInitialStatesJ = function (states) {
	return $author$project$JsonUtil$JObj(
		A2(
			$elm$core$List$map,
			function (_v0) {
				var refKey = _v0.a;
				var fields = _v0.b;
				return _Utils_Tuple2(
					refKey,
					$author$project$JsonUtil$JObj(
						A2(
							$elm$core$List$map,
							function (_v1) {
								var k = _v1.a;
								var v = _v1.b;
								return _Utils_Tuple2(
									k,
									$author$project$JsonUtil$JStr(v));
							},
							$elm$core$Dict$toList(fields))));
			},
			$elm$core$Dict$toList(states)));
};
var $author$project$Types$encodeShotJ = function (shot) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'shot_id',
				$author$project$JsonUtil$JStr(shot.bl)),
				_Utils_Tuple2(
				'duration_sec',
				$author$project$JsonUtil$JNum(shot.bD)),
				_Utils_Tuple2(
				'refs',
				$author$project$JsonUtil$JObj(
					A2(
						$elm$core$List$map,
						function (_v0) {
							var k = _v0.a;
							var v = _v0.b;
							return _Utils_Tuple2(
								k,
								$author$project$JsonUtil$JStr(v));
						},
						shot.be))),
				_Utils_Tuple2(
				'initial_states',
				$author$project$Types$encodeInitialStatesJ(shot.bL)),
				_Utils_Tuple2(
				'global_constraints',
				$author$project$JsonUtil$JObj(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'clean_frame_prefix',
							$author$project$JsonUtil$JStr(shot.aw.aM)),
							_Utils_Tuple2(
							'style',
							$author$project$JsonUtil$JStr(shot.aw.b2)),
							_Utils_Tuple2(
							'lighting',
							$author$project$JsonUtil$JStr(shot.aw.bN))
						]))),
				_Utils_Tuple2(
				'beats',
				$author$project$JsonUtil$JArr(
					A2($elm$core$List$map, $author$project$Types$encodeBeatJ, shot.ar))),
				_Utils_Tuple2(
				'audio_track',
				$author$project$JsonUtil$JObj(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'soundscape',
							$author$project$JsonUtil$JStr(shot.by.b$)),
							_Utils_Tuple2(
							'accent_rule',
							$author$project$JsonUtil$JStr(shot.by.aI)),
							_Utils_Tuple2(
							'music_prompt',
							$author$project$JsonUtil$JStr(shot.by.bS)),
							_Utils_Tuple2(
							'music_duration',
							$author$project$JsonUtil$JNum(shot.by.bR))
						])))
			]));
};
var $author$project$Types$encodeProjectJ = function (p) {
	return $author$project$JsonUtil$JObj(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'title',
				$author$project$JsonUtil$JStr(p.ad)),
				_Utils_Tuple2(
				'references',
				$author$project$JsonUtil$JArr(
					A2($elm$core$List$map, $author$project$Types$encodeReferenceJ, p.bY))),
				_Utils_Tuple2(
				'shots',
				$author$project$JsonUtil$JArr(
					A2($elm$core$List$map, $author$project$Types$encodeShotJ, p.b_)))
			]));
};
var $author$project$Main$saveLocal = _Platform_outgoingPort('saveLocal', $elm$json$Json$Encode$string);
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
var $author$project$Compiler$applyStateEffects = F2(
	function (effects, state) {
		return A3(
			$elm$core$List$foldl,
			F2(
				function (eff, acc) {
					if ($elm$core$String$isEmpty(eff.P) || $elm$core$String$isEmpty(eff.aT)) {
						return acc;
					} else {
						var existing = A2(
							$elm$core$Maybe$withDefault,
							$elm$core$Dict$empty,
							A2($elm$core$Dict$get, eff.P, acc));
						return A3(
							$elm$core$Dict$insert,
							eff.P,
							A3($elm$core$Dict$insert, eff.aT, eff.b6, existing),
							acc);
					}
				}),
			state,
			effects);
	});
var $author$project$Compiler$buildRegistry = F2(
	function (references, refs) {
		var refsById = $elm$core$Dict$fromList(
			A2(
				$elm$core$List$map,
				function (r) {
					return _Utils_Tuple2(r.aY, r);
				},
				references));
		var step = F2(
			function (_v1, acc) {
				var refKey = _v1.a;
				var refId = _v1.b;
				var meta = function () {
					var _v0 = A2($elm$core$Dict$get, refId, refsById);
					if (!_v0.$) {
						var r = _v0.a;
						return r;
					} else {
						return {aY: refId, bT: refId, Y: '', bd: 'unknown'};
					}
				}();
				var isAudio = (meta.bd === 'audio') || A2($elm$core$String$startsWith, 'audio_', refKey);
				if (isAudio) {
					var n = acc.ai + 1;
					var tag = '<Audio ' + ($elm$core$String$fromInt(n) + '>');
					var info = {ak: true, W: tag, X: meta, an: refId, ao: refKey, I: tag};
					return _Utils_update(
						acc,
						{
							ai: n,
							k: A3($elm$core$Dict$insert, refKey, info, acc.k),
							s: _Utils_ap(
								acc.s,
								_List_fromArray(
									[info]))
						});
				} else {
					var sn = acc.aq + 1;
					var subjectTag = '<Subject ' + ($elm$core$String$fromInt(sn) + '>');
					var pn = acc.am + 1;
					var mediaTag = '<Picture ' + ($elm$core$String$fromInt(pn) + '>');
					var info = {ak: false, W: mediaTag, X: meta, an: refId, ao: refKey, I: subjectTag};
					return _Utils_update(
						acc,
						{
							am: pn,
							aq: sn,
							k: A3($elm$core$Dict$insert, refKey, info, acc.k),
							s: _Utils_ap(
								acc.s,
								_List_fromArray(
									[info]))
						});
				}
			});
		var init = {ai: 0, am: 0, aq: 0, k: $elm$core$Dict$empty, s: _List_Nil};
		var acc = A3($elm$core$List$foldl, step, init, refs);
		return {k: acc.k, s: acc.s};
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
var $elm$core$Basics$not = _Basics_not;
var $elm$core$String$toLower = _String_toLower;
var $author$project$Compiler$stripPrefixCI = F2(
	function (prefix, s) {
		var ls = $elm$core$String$toLower(s);
		var lp = $elm$core$String$toLower(prefix);
		return A2($elm$core$String$startsWith, lp, ls) ? A2(
			$elm$core$String$dropLeft,
			$elm$core$String$length(prefix),
			s) : s;
	});
var $author$project$Compiler$buildSubjectDefinitions = F2(
	function (registry, stateSnapshot) {
		var line = function (info) {
			var state = A2(
				$elm$core$Maybe$withDefault,
				$elm$core$Dict$empty,
				A2($elm$core$Dict$get, info.ao, stateSnapshot));
			var stateParts = A2(
				$elm$core$List$map,
				function (_v1) {
					var k = _v1.a;
					var v = _v1.b;
					return k + (': ' + v);
				},
				A2(
					$elm$core$List$filter,
					function (_v0) {
						var k = _v0.a;
						var v = _v0.b;
						return (!$elm$core$String$isEmpty(k)) && (!$elm$core$String$isEmpty(v));
					},
					$elm$core$Dict$toList(state)));
			var stateNote = $elm$core$List$isEmpty(stateParts) ? '' : (' [current state: ' + (A2($elm$core$String$join, '; ', stateParts) + ']'));
			var rawBase = $elm$core$String$isEmpty(info.X.Y) ? info.an : info.X.Y;
			var firstPart = A2(
				$elm$core$Maybe$withDefault,
				rawBase,
				$elm$core$List$head(
					A2($elm$core$String$split, ':', rawBase)));
			var shortBase = A2($author$project$Compiler$stripPrefixCI, 'Centered studio head-and-neck portrait of ', firstPart);
			return info.I + (' is ' + (shortBase + (' from ' + (info.W + (stateNote + '.')))));
		};
		var subjectLines = A2(
			$elm$core$List$map,
			line,
			A2(
				$elm$core$List$filter,
				function (info) {
					return !info.ak;
				},
				registry.s));
		return A2(
			$elm$core$String$join,
			'\n',
			A2($elm$core$List$cons, 'subject_definitions:', subjectLines));
	});
var $elm$core$Basics$negate = function (n) {
	return -n;
};
var $elm$core$String$dropRight = F2(
	function (n, string) {
		return (n < 1) ? string : A3($elm$core$String$slice, 0, -n, string);
	});
var $elm$core$String$endsWith = _String_endsWith;
var $author$project$Compiler$adjustPrefix = function (prefix) {
	var lower = $elm$core$String$toLower(prefix);
	return A2($elm$core$String$endsWith, 'overlays.', lower) ? (A2($elm$core$String$dropRight, 9, prefix) + 'captions.') : (A2($elm$core$String$endsWith, 'overlays', lower) ? (A2($elm$core$String$dropRight, 8, prefix) + 'captions') : prefix);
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
var $elm$core$String$trim = _String_trim;
var $author$project$Compiler$formatEntityEn = F3(
	function (registry, slotMemory, sv) {
		var _v0 = sv.al;
		switch (_v0) {
			case 'ref':
				var _v1 = A2($elm$core$Dict$get, sv.P, registry.k);
				if (!_v1.$) {
					var info = _v1.a;
					return info.I;
				} else {
					return sv.P;
				}
			case 'ref_slot':
				var key = sv.bH + (':' + ($elm$core$String$fromInt(sv.bv) + (':' + sv.bm)));
				var _v2 = A2($elm$core$Dict$get, key, slotMemory);
				if (!_v2.$) {
					var s = _v2.a;
					return s;
				} else {
					return sv.bm;
				}
			case 'quote':
				return '\"' + (sv.ab + '\"');
			case 'attr':
				return sv.au;
			case 'entity':
				var base = $elm$core$String$isEmpty(sv.au) ? sv.V : sv.au;
				var attrs = $elm$core$List$isEmpty(sv.aK) ? '' : (' (' + (A2($elm$core$String$join, ', ', sv.aK) + ')'));
				return $elm$core$String$trim(
					_Utils_ap(base, attrs));
			default:
				return '';
		}
	});
var $author$project$Compiler$formatEntityLojban = function (sv) {
	var _v0 = sv.al;
	switch (_v0) {
		case 'ref':
			return 'la .' + (sv.P + '.');
		case 'ref_slot':
			return 'ri';
		case 'quote':
			return 'zoi gy. ' + (sv.ab + ' .gy');
		case 'attr':
			return $elm$core$String$isEmpty(sv.V) ? 'zo\'e' : sv.V;
		case 'entity':
			return $elm$core$String$isEmpty(sv.V) ? 'zo\'e' : sv.V;
		default:
			return '';
	}
};
var $elm$core$Tuple$pair = F2(
	function (a, b) {
		return _Utils_Tuple2(a, b);
	});
var $author$project$Lexicon$opt = F4(
	function (slots, key, prefix, suffix) {
		var _v0 = A2($elm$core$Dict$get, key, slots);
		if (!_v0.$) {
			var s = _v0.a;
			return $elm$core$String$isEmpty(s) ? '' : _Utils_ap(
				prefix,
				_Utils_ap(s, suffix));
		} else {
			return '';
		}
	});
var $author$project$Lexicon$v = F3(
	function (slots, key, def) {
		var _v0 = A2($elm$core$Dict$get, key, slots);
		if (!_v0.$) {
			var s = _v0.a;
			return $elm$core$String$isEmpty(s) ? def : s;
		} else {
			return def;
		}
	});
var $author$project$Lexicon$renderEn = F4(
	function (selbri, slots, motion, op) {
		var x5 = function (def) {
			return A3($author$project$Lexicon$v, slots, 'x5', def);
		};
		var x4 = function (def) {
			return A3($author$project$Lexicon$v, slots, 'x4', def);
		};
		var x3 = function (def) {
			return A3($author$project$Lexicon$v, slots, 'x3', def);
		};
		var x2 = function (def) {
			return A3($author$project$Lexicon$v, slots, 'x2', def);
		};
		var x1 = function (def) {
			return A3($author$project$Lexicon$v, slots, 'x1', def);
		};
		switch (selbri) {
			case 'klama':
				return x1('subject') + (' moving' + (A4($author$project$Lexicon$opt, slots, 'x2', ' toward ', '') + (A4($author$project$Lexicon$opt, slots, 'x3', ' from ', '') + (A4($author$project$Lexicon$opt, slots, 'x4', ' along ', '') + A4($author$project$Lexicon$opt, slots, 'x5', ' by ', '')))));
			case 'xruti':
				return x1('subject') + (' turning back' + A4($author$project$Lexicon$opt, slots, 'x2', ' toward ', ''));
			case 'klaji':
				return x1('subject') + (' walking' + A4($author$project$Lexicon$opt, slots, 'x2', ' across ', ''));
			case 'bajra':
				return x1('subject') + (' running' + A4($author$project$Lexicon$opt, slots, 'x2', ' along ', ''));
			case 'cpana':
				return x1('object') + (' resting on ' + x2('surface'));
			case 'sanli':
				return x1('subject') + (' standing up' + A4($author$project$Lexicon$opt, slots, 'x2', ' on ', ''));
			case 'zutse':
				return x1('subject') + (' sitting' + A4($author$project$Lexicon$opt, slots, 'x2', ' on ', ''));
			case 'vreta':
				return x1('subject') + (' lying or leaning on ' + x2('surface'));
			case 'catlu':
				return x1('subject') + (' looking' + (A4($author$project$Lexicon$opt, slots, 'x2', ' at ', '') + A4($author$project$Lexicon$opt, slots, 'x3', ' toward ', '')));
			case 'viska':
				return x1('subject') + (' seeing ' + x2('scene'));
			case 'zgana':
				return x1('subject') + (' observing ' + x2('target'));
			case 'tirxu':
				return x1('subject') + (' pushing ' + (x2('object') + A4($author$project$Lexicon$opt, slots, 'x3', ' toward ', '')));
			case 'radno':
				return x1('subject') + (' pulling ' + (x2('object') + A4($author$project$Lexicon$opt, slots, 'x3', ' ', '')));
			case 'lebna':
				return x1('subject') + (' grabbing ' + (x2('object') + A4($author$project$Lexicon$opt, slots, 'x3', ' from ', '')));
			case 'punji':
				return x1('subject') + (' ' + (((motion === 'slam') ? 'slamming' : 'placing') + (' ' + (x2('object') + A4($author$project$Lexicon$opt, slots, 'x3', ' onto ', '')))));
			case 'dunda':
				return x1('subject') + (' handing ' + (x2('item') + A4($author$project$Lexicon$opt, slots, 'x3', ' to ', '')));
			case 'dasni':
				return x1('subject') + (' slipping ' + (x2('garment') + (' on' + A4($author$project$Lexicon$opt, slots, 'x3', ' over ', ''))));
			case 'kargau':
				return x1('subject') + (' ' + (((op === 'open') ? 'pulling open' : ((op === 'close') ? 'closing' : 'operating')) + (' ' + x2('object'))));
			case 'tcidu':
				return x1('subject') + (' reading ' + x2('text'));
			case 'ciska':
				return x1('subject') + (' writing ' + (x2('notes') + A4($author$project$Lexicon$opt, slots, 'x3', ' on ', '')));
			case 'sisti':
				return x1('subject') + (' stopping ' + x2('motion'));
			case 'tavla':
				return x1('subject') + (' speaking' + (A4($author$project$Lexicon$opt, slots, 'x3', ' to ', '') + (A4($author$project$Lexicon$opt, slots, 'x4', ' (', ')') + A4($author$project$Lexicon$opt, slots, 'x2', ' saying ', ''))));
			case 'cusku':
				return x1('subject') + (' uttering ' + (x2('line') + A4($author$project$Lexicon$opt, slots, 'x3', ' toward ', '')));
			case 'tirna':
				return x1('subject') + (' listening to ' + x2('sound'));
			case 'ganse':
				return x1('subject') + (' reacting to ' + x2('stimulus'));
			case 'spofu':
				return x1('object') + (' slipping or breaking' + A4($author$project$Lexicon$opt, slots, 'x2', ' from ', ''));
			case 'carvi':
				return 'rain' + (A4($author$project$Lexicon$opt, slots, 'x2', ' (', ')') + (' pouring' + A4($author$project$Lexicon$opt, slots, 'x1', ' over ', '')));
			case 'gusni':
				return x1('light') + (' illuminating ' + x2('scene'));
			default:
				return $elm$core$String$isEmpty(selbri) ? (x1('subject') + (' ' + x2(''))) : $elm$core$String$trim(
					x1('subject') + (' ' + (selbri + (' ' + x2('')))));
		}
	});
var $author$project$Lexicon$loj = F2(
	function (slots, key) {
		var _v0 = A2($elm$core$Dict$get, key, slots);
		if (!_v0.$) {
			var s = _v0.a;
			return s;
		} else {
			return '';
		}
	});
var $author$project$Lexicon$zoE = F2(
	function (slots, key) {
		var s = A2($author$project$Lexicon$loj, slots, key);
		return $elm$core$String$isEmpty(s) ? 'zo\'e' : s;
	});
var $author$project$Lexicon$renderLojban = F2(
	function (selbri, slots) {
		var x2 = A2($author$project$Lexicon$zoE, slots, 'x2');
		var x1 = A2($author$project$Lexicon$zoE, slots, 'x1');
		var rawX2 = A2($author$project$Lexicon$loj, slots, 'x2');
		var rawX1 = A2($author$project$Lexicon$loj, slots, 'x1');
		var x1r = function (def) {
			return $elm$core$String$isEmpty(rawX1) ? def : rawX1;
		};
		var joinTrim = function (parts) {
			return A2(
				$elm$core$String$join,
				' ',
				A2(
					$elm$core$List$filter,
					A2($elm$core$Basics$composeL, $elm$core$Basics$not, $elm$core$String$isEmpty),
					parts));
		};
		switch (selbri) {
			case 'klama':
				return joinTrim(
					_List_fromArray(
						[
							x1,
							'klama',
							x2,
							A2($author$project$Lexicon$loj, slots, 'x3')
						]));
			case 'xruti':
				return joinTrim(
					_List_fromArray(
						[x1, 'xruti', rawX2]));
			case 'klaji':
				return joinTrim(
					_List_fromArray(
						[x1, 'klaji', rawX2]));
			case 'bajra':
				return joinTrim(
					_List_fromArray(
						[x1, 'bajra', rawX2]));
			case 'cpana':
				return joinTrim(
					_List_fromArray(
						[x1, 'cpana', x2]));
			case 'sanli':
				return joinTrim(
					_List_fromArray(
						[x1, 'sanli']));
			case 'zutse':
				return joinTrim(
					_List_fromArray(
						[x1, 'zutse', rawX2]));
			case 'vreta':
				return joinTrim(
					_List_fromArray(
						[x1, 'vreta', rawX2]));
			case 'catlu':
				return joinTrim(
					_List_fromArray(
						[x1, 'catlu', rawX2]));
			case 'viska':
				return joinTrim(
					_List_fromArray(
						[x1, 'viska', x2]));
			case 'zgana':
				return joinTrim(
					_List_fromArray(
						[x1, 'zgana', x2]));
			case 'tirxu':
				return joinTrim(
					_List_fromArray(
						[x1, 'tirxu', x2]));
			case 'radno':
				return joinTrim(
					_List_fromArray(
						[x1, 'radno', x2]));
			case 'lebna':
				return joinTrim(
					_List_fromArray(
						[x1, 'lebna', x2]));
			case 'punji':
				return joinTrim(
					_List_fromArray(
						[
							x1,
							'punji',
							x2,
							A2($author$project$Lexicon$loj, slots, 'x3')
						]));
			case 'dunda':
				return joinTrim(
					_List_fromArray(
						[
							x1,
							'dunda',
							x2,
							A2($author$project$Lexicon$loj, slots, 'x3')
						]));
			case 'dasni':
				return joinTrim(
					_List_fromArray(
						[x1, 'dasni', x2]));
			case 'kargau':
				return joinTrim(
					_List_fromArray(
						[x1, 'kargau', x2]));
			case 'tcidu':
				return joinTrim(
					_List_fromArray(
						[x1, 'tcidu', x2]));
			case 'ciska':
				return joinTrim(
					_List_fromArray(
						[x1, 'ciska', x2]));
			case 'sisti':
				return joinTrim(
					_List_fromArray(
						[
							x1r('zo\'e'),
							'sisti',
							rawX2
						]));
			case 'tavla':
				return joinTrim(
					_List_fromArray(
						[
							x1r('zo\'e'),
							'tavla',
							rawX2
						]));
			case 'cusku':
				return joinTrim(
					_List_fromArray(
						[x1, 'cusku', x2]));
			case 'tirna':
				return joinTrim(
					_List_fromArray(
						[x1, 'tirna', x2]));
			case 'ganse':
				return joinTrim(
					_List_fromArray(
						[x1, 'ganse', x2]));
			case 'spofu':
				return joinTrim(
					_List_fromArray(
						[
							x1r('zo\'e'),
							'spofu'
						]));
			case 'carvi':
				return joinTrim(
					_List_fromArray(
						['carvi', rawX1]));
			case 'gusni':
				return joinTrim(
					_List_fromArray(
						[x1, 'gusni', x2]));
			default:
				return joinTrim(
					_List_fromArray(
						[
							x1r('zo\'e'),
							selbri,
							rawX2
						]));
		}
	});
var $elm$core$List$sortBy = _List_sortBy;
var $elm$core$String$toUpper = _String_toUpper;
var $author$project$Compiler$compileBeat = F5(
	function (constraints, registry, initialMemory, beatIndex, beat) {
		var textClause = function () {
			var _v12 = beat.a4;
			if (!_v12.$) {
				var ost = _v12.a;
				var mode = $elm$core$String$isEmpty(ost.bh) ? 'visible on-screen text' : ost.bh;
				return ' showing ' + (mode + (' \"' + (ost.ab + '\"')));
			} else {
				return '';
			}
		}();
		var step = F2(
			function (_v11, acc) {
				var actIdx = _v11.a;
				var act = _v11.b;
				var rendered = A2(
					$elm$core$List$map,
					function (_v10) {
						var k = _v10.a;
						var sv = _v10.b;
						return _Utils_Tuple3(
							k,
							A3($author$project$Compiler$formatEntityEn, registry, acc.n, sv),
							$author$project$Compiler$formatEntityLojban(sv));
					},
					A2(
						$elm$core$List$sortBy,
						$elm$core$Tuple$first,
						$elm$core$Dict$toList(act._)));
				var slotEn = $elm$core$Dict$fromList(
					A2(
						$elm$core$List$map,
						function (_v9) {
							var k = _v9.a;
							var e = _v9.b;
							return _Utils_Tuple2(k, e);
						},
						rendered));
				var slotLojban = $elm$core$Dict$fromList(
					A2(
						$elm$core$List$map,
						function (_v8) {
							var k = _v8.a;
							var l = _v8.c;
							return _Utils_Tuple2(k, l);
						},
						rendered));
				var prevActor = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2($elm$core$Dict$get, 'x1', slotEn));
				var op = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.bW;
						},
						A2($elm$core$Dict$get, 'x2', act._)));
				var motion = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.bQ;
						},
						A2($elm$core$Dict$get, 'x3', act._)));
				var phraseEn = A4($author$project$Lexicon$renderEn, act.aB, slotEn, motion, op);
				var memoryKey = function (k) {
					return beat.bz + (':' + ($elm$core$String$fromInt(actIdx) + (':' + k)));
				};
				var slotMemoryNext = A3(
					$elm$core$List$foldl,
					F2(
						function (_v7, mem) {
							var k = _v7.a;
							var e = _v7.b;
							return A3(
								$elm$core$Dict$insert,
								memoryKey(k),
								e,
								mem);
						}),
					acc.n,
					rendered);
				var lojbanPhrase = A2($author$project$Lexicon$renderLojban, act.aB, slotLojban);
				var _v6 = ((act.aN === 'gi\'e') && ((!$elm$core$String$isEmpty(acc.M)) && A2($elm$core$String$startsWith, acc.M + ' ', phraseEn))) ? _Utils_Tuple2(
					_Utils_ap(
						acc.F,
						_List_fromArray(
							[
								'and ' + A2(
								$elm$core$String$dropLeft,
								$elm$core$String$length(acc.M) + 1,
								phraseEn)
							])),
					_Utils_ap(
						acc.G,
						_List_fromArray(
							['gi\'e ' + lojbanPhrase]))) : ((act.aN === 'ba') ? _Utils_Tuple2(
					_Utils_ap(
						acc.F,
						_List_fromArray(
							['then ' + phraseEn])),
					_Utils_ap(
						acc.G,
						_List_fromArray(
							['.i ba ' + lojbanPhrase]))) : _Utils_Tuple2(
					_Utils_ap(
						acc.F,
						_List_fromArray(
							[phraseEn])),
					_Utils_ap(
						acc.G,
						_List_fromArray(
							[lojbanPhrase]))));
				var partsEnNext = _v6.a;
				var partsLojbanNext = _v6.b;
				return {F: partsEnNext, G: partsLojbanNext, M: prevActor, n: slotMemoryNext};
			});
		var prefix = function () {
			var _v5 = beat.a4;
			if (!_v5.$) {
				return $author$project$Compiler$adjustPrefix(constraints.aM);
			} else {
				return constraints.aM;
			}
		}();
		var locTag = function () {
			var _v3 = beat.bP;
			if (!_v3.$) {
				var target = _v3.a;
				var _v4 = A2($elm$core$Dict$get, target, registry.k);
				if (!_v4.$) {
					var info = _v4.a;
					return info.I;
				} else {
					return target;
				}
			} else {
				return '';
			}
		}();
		var locSuffix = $elm$core$String$isEmpty(locTag) ? '' : (' in ' + locTag);
		var lipsClause = beat.bO ? ' with closed, completely still lips and no jaw movement' : '';
		var initAcc = {F: _List_Nil, G: _List_Nil, M: '', n: initialMemory};
		var framing = A2(
			$elm$core$String$join,
			' ',
			A2(
				$elm$core$List$filter,
				A2($elm$core$Basics$composeL, $elm$core$Basics$not, $elm$core$String$isEmpty),
				_List_fromArray(
					[
						beat.as.bG,
						(beat.as.a0 === 'static') ? '' : beat.as.a0
					])));
		var framingPart = $elm$core$String$isEmpty(framing) ? '' : (' ' + (framing + ' of'));
		var finalAcc = A3(
			$elm$core$List$foldl,
			step,
			initAcc,
			A2($elm$core$List$indexedMap, $elm$core$Tuple$pair, beat.ah));
		var dialogueBlock = function () {
			var _v0 = beat.bx;
			if (!_v0.$) {
				var ab = _v0.a;
				var voiceTag = function () {
					var _v2 = A2($elm$core$Dict$get, ab.b8, registry.k);
					if (!_v2.$) {
						var info = _v2.a;
						return info.W;
					} else {
						return '<Audio 1>';
					}
				}();
				var speakerTag = function () {
					var _v1 = A2($elm$core$Dict$get, ab.b0, registry.k);
					if (!_v1.$) {
						var info = _v1.a;
						return info.I;
					} else {
						return 'Speaker';
					}
				}();
				var quoteSlot = $elm$core$List$head(
					A2(
						$elm$core$List$filter,
						function (sv) {
							return sv.al === 'quote';
						},
						A2(
							$elm$core$List$filterMap,
							function (a) {
								return A2($elm$core$Dict$get, 'x2', a._);
							},
							beat.ah)));
				var quoteText = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.ab;
						},
						quoteSlot));
				var lang = $elm$core$String$toUpper(
					A2(
						$elm$core$Maybe$withDefault,
						'zh',
						A2(
							$elm$core$Maybe$map,
							function ($) {
								return $.bM;
							},
							quoteSlot)));
				return '\nDialogue:\n' + (speakerTag + (' (with the voice of ' + (voiceTag + ('), speaking in a calm, decisive tone:\n<d>\n[' + (lang + (']\n' + (quoteText + '\n</d>')))))));
			} else {
				return '';
			}
		}();
		var actionLine = '[Shot ' + ($elm$core$String$fromInt(beatIndex + 1) + (']\n' + (beat.b4 + ('\nAction: ' + (prefix + (framingPart + (' ' + (A2($elm$core$String$join, ', ', finalAcc.F) + (locSuffix + (textClause + (lipsClause + '.')))))))))));
		return {
			n: finalAcc.n,
			aG: _Utils_ap(actionLine, dialogueBlock),
			aH: '[Shot ' + ($elm$core$String$fromInt(beatIndex + 1) + ('] ' + A2($elm$core$String$join, ' ', finalAcc.G)))
		};
	});
var $elm$core$String$concat = function (strings) {
	return A2($elm$core$String$join, '', strings);
};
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
var $elm$core$Tuple$second = function (_v0) {
	var y = _v0.b;
	return y;
};
var $author$project$Compiler$compileShot = F2(
	function (references, shot) {
		var summaryBeats = A2(
			$elm$core$String$join,
			'; ',
			A2(
				$elm$core$List$map,
				function (b) {
					return A2(
						$elm$core$String$join,
						'->',
						A2(
							$elm$core$List$map,
							function ($) {
								return $.aB;
							},
							b.ah));
				},
				shot.ar));
		var registry = A2($author$project$Compiler$buildRegistry, references, shot.be);
		var step = F2(
			function (_v0, acc) {
				var beatIndex = _v0.a;
				var beat = _v0.b;
				var out = A5($author$project$Compiler$compileBeat, shot.aw, registry, acc.n, beatIndex, beat);
				var nextState = A2($author$project$Compiler$applyStateEffects, beat.b1, acc.O);
				return {
					S: _Utils_ap(
						acc.S,
						_List_fromArray(
							[out.aG])),
					T: _Utils_ap(
						acc.T,
						_List_fromArray(
							[out.aH])),
					n: out.n,
					O: nextState
				};
			});
		var refIds = A2($elm$core$List$map, $elm$core$Tuple$second, shot.be);
		var initLoop = {S: _List_Nil, T: _List_Nil, n: $elm$core$Dict$empty, O: shot.bL};
		var _final = A3(
			$elm$core$List$foldl,
			step,
			initLoop,
			A2($elm$core$List$indexedMap, $elm$core$Tuple$pair, shot.ar));
		var subjectDefs = A2($author$project$Compiler$buildSubjectDefinitions, registry, _final.O);
		var dialogs = $elm$core$String$concat(
			A2(
				$elm$core$List$map,
				function ($) {
					return $.ab;
				},
				A2(
					$elm$core$List$filter,
					function (sv) {
						return sv.al === 'quote';
					},
					A2(
						$elm$core$List$filterMap,
						function (a) {
							return A2($elm$core$Dict$get, 'x2', a._);
						},
						A2(
							$elm$core$List$concatMap,
							function ($) {
								return $.ah;
							},
							shot.ar)))));
		var detailedParts = A2(
			$elm$core$List$filter,
			A2($elm$core$Basics$composeL, $elm$core$Basics$not, $elm$core$String$isEmpty),
			_List_fromArray(
				[shot.aw.b2, shot.aw.bN, 'clean bottom frame.']));
		var detailedDesc = 'detailed_description:\n' + A2($elm$core$String$join, ', ', detailedParts);
		var audio = shot.by;
		var soundscapeParts = A2(
			$elm$core$String$join,
			' ',
			A2(
				$elm$core$List$filter,
				A2($elm$core$Basics$composeL, $elm$core$Basics$not, $elm$core$String$isEmpty),
				_List_fromArray(
					[
						audio.b$,
						$elm$core$String$isEmpty(audio.aI) ? '' : ('All spoken lines are delivered in ' + audio.aI)
					])));
		var prompt = A2(
			$elm$core$String$join,
			'\n',
			_Utils_ap(
				_List_fromArray(
					[subjectDefs, 'summary:\n' + summaryBeats, detailedDesc]),
				_Utils_ap(
					_final.S,
					_List_fromArray(
						['overall_soundscape:\n' + soundscapeParts]))));
		return {aP: dialogs, aQ: shot.bD, aU: _final.O, a_: _final.T, a1: audio.bR, a2: audio.bS, Y: prompt, bc: refIds, bf: registry.s, bk: shot.bl, bn: subjectDefs, k: registry.k};
	});
var $author$project$Compiler$compileAll = function (project) {
	return A2(
		$elm$core$List$map,
		function (shot) {
			return _Utils_Tuple2(
				shot.bl,
				A2($author$project$Compiler$compileShot, project.bY, shot));
		},
		project.b_);
};
var $author$project$Main$copyToClipboard = _Platform_outgoingPort('copyToClipboard', $elm$json$Json$Encode$string);
var $author$project$Types$Project = F3(
	function (title, references, shots) {
		return {bY: references, b_: shots, ad: title};
	});
var $author$project$Types$andMap = $elm$json$Json$Decode$map2($elm$core$Basics$apR);
var $author$project$Types$Reference = F4(
	function (id, ref_type, name, prompt) {
		return {aY: id, bT: name, Y: prompt, bd: ref_type};
	});
var $elm$json$Json$Decode$field = _Json_decodeField;
var $elm$json$Json$Decode$oneOf = _Json_oneOf;
var $author$project$Types$withDefault = F3(
	function (name, dec, def) {
		return $elm$json$Json$Decode$oneOf(
			_List_fromArray(
				[
					A2($elm$json$Json$Decode$field, name, dec),
					$elm$json$Json$Decode$succeed(def)
				]));
	});
var $author$project$Types$decodeReference = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'prompt', $elm$json$Json$Decode$string, ''),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'name', $elm$json$Json$Decode$string, '未命名資產'),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'type', $elm$json$Json$Decode$string, 'character'),
			A2(
				$author$project$Types$andMap,
				A3($author$project$Types$withDefault, 'id', $elm$json$Json$Decode$string, 'ref'),
				$elm$json$Json$Decode$succeed($author$project$Types$Reference)))));
var $author$project$Types$ShotAst = F7(
	function (shot_id, duration_sec, refs, initial_states, global_constraints, beats, audio_track) {
		return {by: audio_track, ar: beats, bD: duration_sec, aw: global_constraints, bL: initial_states, be: refs, bl: shot_id};
	});
var $author$project$Types$AudioTrack = F4(
	function (soundscape, accent_rule, music_prompt, music_duration) {
		return {aI: accent_rule, bR: music_duration, bS: music_prompt, b$: soundscape};
	});
var $elm$json$Json$Decode$float = _Json_decodeFloat;
var $elm$json$Json$Decode$int = _Json_decodeInt;
var $elm$core$String$toFloat = _String_toFloat;
var $author$project$Types$lenientNumber = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			$elm$json$Json$Decode$float,
			A2($elm$json$Json$Decode$map, $elm$core$Basics$toFloat, $elm$json$Json$Decode$int),
			A2(
			$elm$json$Json$Decode$map,
			function (s) {
				return A2(
					$elm$core$Maybe$withDefault,
					0,
					$elm$core$String$toFloat(s));
			},
			$elm$json$Json$Decode$string)
		]));
var $author$project$Types$decodeAudioTrack = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'music_duration', $author$project$Types$lenientNumber, 0),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'music_prompt', $elm$json$Json$Decode$string, ''),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'accent_rule', $elm$json$Json$Decode$string, ''),
			A2(
				$author$project$Types$andMap,
				A3($author$project$Types$withDefault, 'soundscape', $elm$json$Json$Decode$string, ''),
				$elm$json$Json$Decode$succeed($author$project$Types$AudioTrack)))));
var $author$project$Types$Beat = F9(
	function (beat_id, time_range, camera, location_ref, actions, audio_binding, on_screen_text, lips_closed, state_effects) {
		return {ah: actions, bx: audio_binding, bz: beat_id, as: camera, bO: lips_closed, bP: location_ref, a4: on_screen_text, b1: state_effects, b4: time_range};
	});
var $elm$json$Json$Decode$bool = _Json_decodeBool;
var $author$project$Types$Action = F3(
	function (selbri, connector, slots) {
		return {aN: connector, aB: selbri, _: slots};
	});
var $author$project$Types$SlotValue = function (kind) {
	return function (target) {
		return function (from_beat) {
			return function (action_index) {
				return function (slot) {
					return function (text) {
						return function (lang) {
							return function (en) {
								return function (lojban) {
									return function (attrs) {
										return function (motion) {
											return function (op) {
												return {bv: action_index, aK: attrs, au: en, bH: from_beat, al: kind, bM: lang, V: lojban, bQ: motion, bW: op, bm: slot, P: target, ab: text};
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
	};
};
var $elm$json$Json$Decode$list = _Json_decodeList;
var $author$project$Types$decodeSlot = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'op', $elm$json$Json$Decode$string, ''),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'motion', $elm$json$Json$Decode$string, ''),
		A2(
			$author$project$Types$andMap,
			A3(
				$author$project$Types$withDefault,
				'attrs',
				$elm$json$Json$Decode$list($elm$json$Json$Decode$string),
				_List_Nil),
			A2(
				$author$project$Types$andMap,
				A3($author$project$Types$withDefault, 'lojban', $elm$json$Json$Decode$string, ''),
				A2(
					$author$project$Types$andMap,
					A3($author$project$Types$withDefault, 'en', $elm$json$Json$Decode$string, ''),
					A2(
						$author$project$Types$andMap,
						A3($author$project$Types$withDefault, 'lang', $elm$json$Json$Decode$string, 'zh'),
						A2(
							$author$project$Types$andMap,
							A3($author$project$Types$withDefault, 'text', $elm$json$Json$Decode$string, ''),
							A2(
								$author$project$Types$andMap,
								A3($author$project$Types$withDefault, 'slot', $elm$json$Json$Decode$string, ''),
								A2(
									$author$project$Types$andMap,
									A3($author$project$Types$withDefault, 'action_index', $elm$json$Json$Decode$int, 0),
									A2(
										$author$project$Types$andMap,
										A3($author$project$Types$withDefault, 'from_beat', $elm$json$Json$Decode$string, ''),
										A2(
											$author$project$Types$andMap,
											A3($author$project$Types$withDefault, 'target', $elm$json$Json$Decode$string, ''),
											A2(
												$author$project$Types$andMap,
												A3($author$project$Types$withDefault, 'type', $elm$json$Json$Decode$string, 'empty'),
												$elm$json$Json$Decode$succeed($author$project$Types$SlotValue)))))))))))));
var $elm$json$Json$Decode$keyValuePairs = _Json_decodeKeyValuePairs;
var $elm$json$Json$Decode$dict = function (decoder) {
	return A2(
		$elm$json$Json$Decode$map,
		$elm$core$Dict$fromList,
		$elm$json$Json$Decode$keyValuePairs(decoder));
};
var $elm$core$Dict$foldl = F3(
	function (func, acc, dict) {
		foldl:
		while (true) {
			if (dict.$ === -2) {
				return acc;
			} else {
				var key = dict.b;
				var value = dict.c;
				var left = dict.d;
				var right = dict.e;
				var $temp$func = func,
					$temp$acc = A3(
					func,
					key,
					value,
					A3($elm$core$Dict$foldl, func, acc, left)),
					$temp$dict = right;
				func = $temp$func;
				acc = $temp$acc;
				dict = $temp$dict;
				continue foldl;
			}
		}
	});
var $elm$core$Dict$filter = F2(
	function (isGood, dict) {
		return A3(
			$elm$core$Dict$foldl,
			F3(
				function (k, v, d) {
					return A2(isGood, k, v) ? A3($elm$core$Dict$insert, k, v, d) : d;
				}),
			$elm$core$Dict$empty,
			dict);
	});
var $elm$core$Basics$neq = _Utils_notEqual;
var $author$project$Types$isMeaningfulSlot = function (s) {
	return (s.al !== 'empty') || ((!$elm$core$String$isEmpty(s.bQ)) || (!$elm$core$String$isEmpty(s.bW)));
};
var $elm$json$Json$Decode$null = _Json_decodeNull;
var $author$project$Types$nullableString = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			$elm$json$Json$Decode$string,
			$elm$json$Json$Decode$null('')
		]));
var $author$project$Types$decodeAction = A2(
	$author$project$Types$andMap,
	A2(
		$elm$json$Json$Decode$map,
		$elm$core$Dict$filter(
			F2(
				function (_v0, s) {
					return $author$project$Types$isMeaningfulSlot(s);
				})),
		A3(
			$author$project$Types$withDefault,
			'slots',
			$elm$json$Json$Decode$dict($author$project$Types$decodeSlot),
			$elm$core$Dict$empty)),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'connector', $author$project$Types$nullableString, ''),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'selbri', $elm$json$Json$Decode$string, 'sanli'),
			$elm$json$Json$Decode$succeed($author$project$Types$Action))));
var $author$project$Types$AudioBinding = F2(
	function (speaker_ref, voice_ref) {
		return {b0: speaker_ref, b8: voice_ref};
	});
var $author$project$Types$decodeAudioBinding = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'voice_ref', $elm$json$Json$Decode$string, ''),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'speaker_ref', $elm$json$Json$Decode$string, ''),
		$elm$json$Json$Decode$succeed($author$project$Types$AudioBinding)));
var $author$project$Types$Camera = F2(
	function (framing, movement) {
		return {bG: framing, a0: movement};
	});
var $author$project$Types$decodeCamera = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'movement', $elm$json$Json$Decode$string, 'static'),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'framing', $elm$json$Json$Decode$string, 'Medium shot'),
		$elm$json$Json$Decode$succeed($author$project$Types$Camera)));
var $author$project$Types$OnScreenText = F2(
	function (text, render_mode) {
		return {bh: render_mode, ab: text};
	});
var $author$project$Types$decodeOnScreenText = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'render_mode', $elm$json$Json$Decode$string, 'visible on-screen text'),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'text', $elm$json$Json$Decode$string, ''),
		$elm$json$Json$Decode$succeed($author$project$Types$OnScreenText)));
var $author$project$Types$StateEffect = F3(
	function (target, field, value) {
		return {aT: field, P: target, b6: value};
	});
var $elm$core$String$fromFloat = _String_fromNumber;
var $author$project$Types$lenientString = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			$elm$json$Json$Decode$string,
			A2($elm$json$Json$Decode$map, $elm$core$String$fromInt, $elm$json$Json$Decode$int),
			A2($elm$json$Json$Decode$map, $elm$core$String$fromFloat, $elm$json$Json$Decode$float),
			A2(
			$elm$json$Json$Decode$map,
			function (b) {
				return b ? 'true' : 'false';
			},
			$elm$json$Json$Decode$bool),
			$elm$json$Json$Decode$null('')
		]));
var $author$project$Types$decodeStateEffect = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'value', $author$project$Types$lenientString, ''),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'field', $author$project$Types$lenientString, ''),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'target', $author$project$Types$lenientString, ''),
			$elm$json$Json$Decode$succeed($author$project$Types$StateEffect))));
var $author$project$Types$emptyCamera = {bG: 'Medium shot', a0: 'static'};
var $elm$json$Json$Decode$nullable = function (decoder) {
	return $elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				$elm$json$Json$Decode$null($elm$core$Maybe$Nothing),
				A2($elm$json$Json$Decode$map, $elm$core$Maybe$Just, decoder)
			]));
};
var $author$project$Types$maybeField = F2(
	function (name, dec) {
		return $elm$json$Json$Decode$oneOf(
			_List_fromArray(
				[
					A2(
					$elm$json$Json$Decode$field,
					name,
					$elm$json$Json$Decode$nullable(dec)),
					$elm$json$Json$Decode$succeed($elm$core$Maybe$Nothing)
				]));
	});
var $author$project$Types$decodeBeat = A2(
	$author$project$Types$andMap,
	A3(
		$author$project$Types$withDefault,
		'state_effects',
		$elm$json$Json$Decode$list($author$project$Types$decodeStateEffect),
		_List_Nil),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'lips_closed', $elm$json$Json$Decode$bool, false),
		A2(
			$author$project$Types$andMap,
			A2($author$project$Types$maybeField, 'on_screen_text', $author$project$Types$decodeOnScreenText),
			A2(
				$author$project$Types$andMap,
				A2($author$project$Types$maybeField, 'audio_binding', $author$project$Types$decodeAudioBinding),
				A2(
					$author$project$Types$andMap,
					A3(
						$author$project$Types$withDefault,
						'actions',
						$elm$json$Json$Decode$list($author$project$Types$decodeAction),
						_List_Nil),
					A2(
						$author$project$Types$andMap,
						A2($author$project$Types$maybeField, 'location_ref', $elm$json$Json$Decode$string),
						A2(
							$author$project$Types$andMap,
							A3($author$project$Types$withDefault, 'camera', $author$project$Types$decodeCamera, $author$project$Types$emptyCamera),
							A2(
								$author$project$Types$andMap,
								A3($author$project$Types$withDefault, 'time_range', $elm$json$Json$Decode$string, '00:00-00:02'),
								A2(
									$author$project$Types$andMap,
									A3($author$project$Types$withDefault, 'beat_id', $elm$json$Json$Decode$string, 'beat_1'),
									$elm$json$Json$Decode$succeed($author$project$Types$Beat))))))))));
var $author$project$Types$GlobalConstraints = F3(
	function (clean_frame_prefix, style, lighting) {
		return {aM: clean_frame_prefix, bN: lighting, b2: style};
	});
var $author$project$Types$emptyGlobalConstraints = {aM: 'no subtitles or overlays.', bN: 'soft natural light', b2: '35mm realistic film still'};
var $author$project$Types$decodeGlobalConstraints = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'lighting', $elm$json$Json$Decode$string, $author$project$Types$emptyGlobalConstraints.bN),
	A2(
		$author$project$Types$andMap,
		A3($author$project$Types$withDefault, 'style', $elm$json$Json$Decode$string, $author$project$Types$emptyGlobalConstraints.b2),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'clean_frame_prefix', $elm$json$Json$Decode$string, $author$project$Types$emptyGlobalConstraints.aM),
			$elm$json$Json$Decode$succeed($author$project$Types$GlobalConstraints))));
var $author$project$Types$decodeInitialStates = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			$elm$json$Json$Decode$dict(
			$elm$json$Json$Decode$dict($author$project$Types$lenientString)),
			$elm$json$Json$Decode$succeed($elm$core$Dict$empty)
		]));
var $author$project$Types$decodeRefs = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			$elm$json$Json$Decode$keyValuePairs($elm$json$Json$Decode$string),
			$elm$json$Json$Decode$succeed(_List_Nil)
		]));
var $author$project$Types$emptyAudioTrack = {aI: '', bR: 0, bS: '', b$: ''};
var $author$project$Types$decodeShot = A2(
	$author$project$Types$andMap,
	A3($author$project$Types$withDefault, 'audio_track', $author$project$Types$decodeAudioTrack, $author$project$Types$emptyAudioTrack),
	A2(
		$author$project$Types$andMap,
		A3(
			$author$project$Types$withDefault,
			'beats',
			$elm$json$Json$Decode$list($author$project$Types$decodeBeat),
			_List_Nil),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'global_constraints', $author$project$Types$decodeGlobalConstraints, $author$project$Types$emptyGlobalConstraints),
			A2(
				$author$project$Types$andMap,
				A3($author$project$Types$withDefault, 'initial_states', $author$project$Types$decodeInitialStates, $elm$core$Dict$empty),
				A2(
					$author$project$Types$andMap,
					A3($author$project$Types$withDefault, 'refs', $author$project$Types$decodeRefs, _List_Nil),
					A2(
						$author$project$Types$andMap,
						A3($author$project$Types$withDefault, 'duration_sec', $author$project$Types$lenientNumber, 8),
						A2(
							$author$project$Types$andMap,
							A3($author$project$Types$withDefault, 'shot_id', $elm$json$Json$Decode$string, 'shot_1'),
							$elm$json$Json$Decode$succeed($author$project$Types$ShotAst))))))));
var $author$project$Types$defaultProjectTitle = '未命名專案';
var $author$project$Types$decodeProject = A2(
	$author$project$Types$andMap,
	A3(
		$author$project$Types$withDefault,
		'shots',
		$elm$json$Json$Decode$list($author$project$Types$decodeShot),
		_List_Nil),
	A2(
		$author$project$Types$andMap,
		A3(
			$author$project$Types$withDefault,
			'references',
			$elm$json$Json$Decode$list($author$project$Types$decodeReference),
			_List_Nil),
		A2(
			$author$project$Types$andMap,
			A3($author$project$Types$withDefault, 'title', $elm$json$Json$Decode$string, $author$project$Types$defaultProjectTitle),
			$elm$json$Json$Decode$succeed($author$project$Types$Project))));
var $elm$json$Json$Decode$decodeString = _Json_runOnString;
var $author$project$Main$downloadFile = _Platform_outgoingPort(
	'downloadFile',
	function ($) {
		return $elm$json$Json$Encode$object(
			_List_fromArray(
				[
					_Utils_Tuple2(
					'content',
					$elm$json$Json$Encode$string($.at)),
					_Utils_Tuple2(
					'filename',
					$elm$json$Json$Encode$string($.av)),
					_Utils_Tuple2(
					'mime',
					$elm$json$Json$Encode$string($.ay))
				]));
	});
var $author$project$Types$emptyBeat = {ah: _List_Nil, bx: $elm$core$Maybe$Nothing, bz: 'beat_1', as: $author$project$Types$emptyCamera, bO: false, bP: $elm$core$Maybe$Nothing, a4: $elm$core$Maybe$Nothing, b1: _List_Nil, b4: '00:00-00:02'};
var $author$project$Main$findShot = F2(
	function (id, shots) {
		var _v0 = $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (s) {
					return _Utils_eq(s.bl, id);
				},
				shots));
		if (!_v0.$) {
			var s = _v0.a;
			return $elm$core$Maybe$Just(s);
		} else {
			return $elm$core$List$head(shots);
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
var $elm$core$List$maximum = function (list) {
	if (list.b) {
		var x = list.a;
		var xs = list.b;
		return $elm$core$Maybe$Just(
			A3($elm$core$List$foldl, $elm$core$Basics$max, x, xs));
	} else {
		return $elm$core$Maybe$Nothing;
	}
};
var $elm$core$List$member = F2(
	function (x, xs) {
		return A2(
			$elm$core$List$any,
			function (a) {
				return _Utils_eq(a, x);
			},
			xs);
	});
var $author$project$Main$uniqueId = F2(
	function (exists, base) {
		if (!exists(base)) {
			return base;
		} else {
			var go = function (n) {
				go:
				while (true) {
					var candidate = base + ('_' + $elm$core$String$fromInt(n));
					if (exists(candidate)) {
						var $temp$n = n + 1;
						n = $temp$n;
						continue go;
					} else {
						return candidate;
					}
				}
			};
			return go(2);
		}
	});
var $author$project$Main$updateSelectedShot = F2(
	function (f, model) {
		var p = model.a;
		var targetId = function () {
			var _v0 = A2($author$project$Main$findShot, model.h, p.b_);
			if (!_v0.$) {
				var s = _v0.a;
				return s.bl;
			} else {
				return model.h;
			}
		}();
		var shotsNext = A2(
			$elm$core$List$map,
			function (s) {
				return _Utils_eq(s.bl, targetId) ? f(s) : s;
			},
			p.b_);
		return _Utils_update(
			model,
			{
				a: _Utils_update(
					p,
					{b_: shotsNext})
			});
	});
var $author$project$Main$mountRef = F2(
	function (refId, model) {
		var updated = A2(
			$author$project$Main$updateSelectedShot,
			function (shot) {
				var _v0 = $elm$core$List$head(
					A2(
						$elm$core$List$filter,
						function (r) {
							return _Utils_eq(r.aY, refId);
						},
						model.a.bY));
				if (_v0.$ === 1) {
					return shot;
				} else {
					var r = _v0.a;
					var prefix = (r.bd === 'audio') ? 'audio_' : 'subject_';
					var keys = A2($elm$core$List$map, $elm$core$Tuple$first, shot.be);
					var nums = A2(
						$elm$core$List$filterMap,
						function (k) {
							return $elm$core$String$toInt(
								A2(
									$elm$core$String$dropLeft,
									$elm$core$String$length(prefix),
									k));
						},
						A2(
							$elm$core$List$filter,
							$elm$core$String$startsWith(prefix),
							keys));
					var n = A2(
						$elm$core$Maybe$withDefault,
						0,
						$elm$core$List$maximum(nums)) + 1;
					var key = A2(
						$author$project$Main$uniqueId,
						function (k) {
							return A2($elm$core$List$member, k, keys);
						},
						_Utils_ap(
							prefix,
							$elm$core$String$fromInt(n)));
					return _Utils_update(
						shot,
						{
							be: _Utils_ap(
								shot.be,
								_List_fromArray(
									[
										_Utils_Tuple2(key, refId)
									]))
						});
				}
			},
			model);
		return _Utils_update(
			updated,
			{D: ''});
	});
var $author$project$Types$newShot = F2(
	function (shotId, refs) {
		return {
			by: $author$project$Types$emptyAudioTrack,
			ar: _List_fromArray(
				[
					_Utils_update(
					$author$project$Types$emptyBeat,
					{bz: 'beat_1', b4: '00:00-00:04'})
				]),
			bD: 8,
			aw: $author$project$Types$emptyGlobalConstraints,
			bL: $elm$core$Dict$empty,
			be: refs,
			bl: shotId
		};
	});
var $elm$core$Platform$Cmd$none = $elm$core$Platform$Cmd$batch(_List_Nil);
var $author$project$Main$noCmd = function (model) {
	return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
};
var $author$project$Main$parseCandidateKey = function (key) {
	var _v0 = A2($elm$core$String$split, '|', key);
	if (((_v0.b && _v0.b.b) && _v0.b.b.b) && (!_v0.b.b.b.b)) {
		var b = _v0.a;
		var _v1 = _v0.b;
		var i = _v1.a;
		var _v2 = _v1.b;
		var s = _v2.a;
		return _Utils_Tuple3(
			b,
			A2(
				$elm$core$Maybe$withDefault,
				0,
				$elm$core$String$toInt(i)),
			s);
	} else {
		return _Utils_Tuple3('', 0, '');
	}
};
var $author$project$Main$pickFile = _Platform_outgoingPort(
	'pickFile',
	function ($) {
		return $elm$json$Json$Encode$null;
	});
var $elm$core$Bitwise$and = _Bitwise_and;
var $elm$core$Bitwise$shiftRightBy = _Bitwise_shiftRightBy;
var $elm$core$String$repeatHelp = F3(
	function (n, chunk, result) {
		return (n <= 0) ? result : A3(
			$elm$core$String$repeatHelp,
			n >> 1,
			_Utils_ap(chunk, chunk),
			(!(n & 1)) ? result : _Utils_ap(result, chunk));
	});
var $elm$core$String$repeat = F2(
	function (n, chunk) {
		return A3($elm$core$String$repeatHelp, n, chunk, '');
	});
var $author$project$JsonUtil$pad = function (n) {
	return A2($elm$core$String$repeat, n, ' ');
};
var $author$project$JsonUtil$prettyHelp = F2(
	function (indent, j) {
		switch (j.$) {
			case 0:
				var s = j.a;
				return A2(
					$elm$json$Json$Encode$encode,
					0,
					$elm$json$Json$Encode$string(s));
			case 1:
				var n = j.a;
				return _Utils_eq(
					n,
					$elm$core$Basics$floor(n)) ? $elm$core$String$fromInt(
					$elm$core$Basics$floor(n)) : $elm$core$String$fromFloat(n);
			case 2:
				if (j.a) {
					return 'true';
				} else {
					return 'false';
				}
			case 3:
				return 'null';
			case 4:
				if (!j.a.b) {
					return '[]';
				} else {
					var items = j.a;
					return '[\n' + (A2(
						$elm$core$String$join,
						',\n',
						A2(
							$elm$core$List$map,
							function (x) {
								return _Utils_ap(
									$author$project$JsonUtil$pad(indent + 2),
									A2($author$project$JsonUtil$prettyHelp, indent + 2, x));
							},
							items)) + ('\n' + ($author$project$JsonUtil$pad(indent) + ']')));
				}
			default:
				if (!j.a.b) {
					return '{}';
				} else {
					var pairs = j.a;
					return '{\n' + (A2(
						$elm$core$String$join,
						',\n',
						A2(
							$elm$core$List$map,
							function (_v1) {
								var k = _v1.a;
								var v = _v1.b;
								return $author$project$JsonUtil$pad(indent + 2) + (A2(
									$elm$json$Json$Encode$encode,
									0,
									$elm$json$Json$Encode$string(k)) + (': ' + A2($author$project$JsonUtil$prettyHelp, indent + 2, v)));
							},
							pairs)) + ('\n' + ($author$project$JsonUtil$pad(indent) + '}')));
				}
		}
	});
var $author$project$JsonUtil$pretty = $author$project$JsonUtil$prettyHelp(0);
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
var $elm$core$List$takeReverse = F3(
	function (n, list, kept) {
		takeReverse:
		while (true) {
			if (n <= 0) {
				return kept;
			} else {
				if (!list.b) {
					return kept;
				} else {
					var x = list.a;
					var xs = list.b;
					var $temp$n = n - 1,
						$temp$list = xs,
						$temp$kept = A2($elm$core$List$cons, x, kept);
					n = $temp$n;
					list = $temp$list;
					kept = $temp$kept;
					continue takeReverse;
				}
			}
		}
	});
var $elm$core$List$takeTailRec = F2(
	function (n, list) {
		return $elm$core$List$reverse(
			A3($elm$core$List$takeReverse, n, list, _List_Nil));
	});
var $elm$core$List$takeFast = F3(
	function (ctr, n, list) {
		if (n <= 0) {
			return _List_Nil;
		} else {
			var _v0 = _Utils_Tuple2(n, list);
			_v0$1:
			while (true) {
				_v0$5:
				while (true) {
					if (!_v0.b.b) {
						return list;
					} else {
						if (_v0.b.b.b) {
							switch (_v0.a) {
								case 1:
									break _v0$1;
								case 2:
									var _v2 = _v0.b;
									var x = _v2.a;
									var _v3 = _v2.b;
									var y = _v3.a;
									return _List_fromArray(
										[x, y]);
								case 3:
									if (_v0.b.b.b.b) {
										var _v4 = _v0.b;
										var x = _v4.a;
										var _v5 = _v4.b;
										var y = _v5.a;
										var _v6 = _v5.b;
										var z = _v6.a;
										return _List_fromArray(
											[x, y, z]);
									} else {
										break _v0$5;
									}
								default:
									if (_v0.b.b.b.b && _v0.b.b.b.b.b) {
										var _v7 = _v0.b;
										var x = _v7.a;
										var _v8 = _v7.b;
										var y = _v8.a;
										var _v9 = _v8.b;
										var z = _v9.a;
										var _v10 = _v9.b;
										var w = _v10.a;
										var tl = _v10.b;
										return (ctr > 1000) ? A2(
											$elm$core$List$cons,
											x,
											A2(
												$elm$core$List$cons,
												y,
												A2(
													$elm$core$List$cons,
													z,
													A2(
														$elm$core$List$cons,
														w,
														A2($elm$core$List$takeTailRec, n - 4, tl))))) : A2(
											$elm$core$List$cons,
											x,
											A2(
												$elm$core$List$cons,
												y,
												A2(
													$elm$core$List$cons,
													z,
													A2(
														$elm$core$List$cons,
														w,
														A3($elm$core$List$takeFast, ctr + 1, n - 4, tl)))));
									} else {
										break _v0$5;
									}
							}
						} else {
							if (_v0.a === 1) {
								break _v0$1;
							} else {
								break _v0$5;
							}
						}
					}
				}
				return list;
			}
			var _v1 = _v0.b;
			var x = _v1.a;
			return _List_fromArray(
				[x]);
		}
	});
var $elm$core$List$take = F2(
	function (n, list) {
		return A3($elm$core$List$takeFast, 0, n, list);
	});
var $author$project$Main$removeAt = F2(
	function (idx, list) {
		return _Utils_ap(
			A2($elm$core$List$take, idx, list),
			A2($elm$core$List$drop, idx + 1, list));
	});
var $elm$core$String$filter = _String_filter;
var $author$project$Main$safeFilename = function (s) {
	var cleaned = A2(
		$elm$core$String$filter,
		function (c) {
			return !A2(
				$elm$core$List$member,
				c,
				_List_fromArray(
					['/', '\\', ':', '*', '?', '\"', '<', '>', '|']));
		},
		s);
	return $elm$core$String$isEmpty(cleaned) ? 'project' : cleaned;
};
var $elm$core$Dict$singleton = F2(
	function (key, value) {
		return A5($elm$core$Dict$RBNode_elm_builtin, 1, key, value, $elm$core$Dict$RBEmpty_elm_builtin, $elm$core$Dict$RBEmpty_elm_builtin);
	});
var $author$project$Main$splitAttrs = function (s) {
	return A2(
		$elm$core$List$filter,
		A2($elm$core$Basics$composeL, $elm$core$Basics$not, $elm$core$String$isEmpty),
		A2(
			$elm$core$List$map,
			$elm$core$String$trim,
			A2($elm$core$String$split, ',', s)));
};
var $author$project$Main$updateBeat = F3(
	function (beatId, f, model) {
		return A2(
			$author$project$Main$updateSelectedShot,
			function (shot) {
				return _Utils_update(
					shot,
					{
						ar: A2(
							$elm$core$List$map,
							function (b) {
								return _Utils_eq(b.bz, beatId) ? f(b) : b;
							},
							shot.ar)
					});
			},
			model);
	});
var $author$project$Main$updateAction = F4(
	function (beatId, idx, f, model) {
		return A3(
			$author$project$Main$updateBeat,
			beatId,
			function (beat) {
				return _Utils_update(
					beat,
					{
						ah: A2(
							$elm$core$List$indexedMap,
							F2(
								function (i, a) {
									return _Utils_eq(i, idx) ? f(a) : a;
								}),
							beat.ah)
					});
			},
			model);
	});
var $author$project$Main$updateSlot = F5(
	function (beatId, idx, slotName, f, model) {
		return A4(
			$author$project$Main$updateAction,
			beatId,
			idx,
			function (a) {
				var old = A2(
					$elm$core$Maybe$withDefault,
					$author$project$Types$emptySlot,
					A2($elm$core$Dict$get, slotName, a._));
				var _new = f(old);
				var slotsNext = ((_new.al === 'empty') && ($elm$core$String$isEmpty(_new.bQ) && $elm$core$String$isEmpty(_new.bW))) ? A2($elm$core$Dict$remove, slotName, a._) : A3($elm$core$Dict$insert, slotName, _new, a._);
				return _Utils_update(
					a,
					{_: slotsNext});
			},
			model);
	});
var $author$project$Main$updateInner = F2(
	function (msg, model) {
		switch (msg.$) {
			case 0:
				return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
			case 1:
				var t = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							a: function (p) {
								return _Utils_update(
									p,
									{ad: t});
							}(model.a)
						}),
					$elm$core$Platform$Cmd$none);
			case 2:
				var id = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: '', h: id}),
					$elm$core$Platform$Cmd$none);
			case 3:
				var p = model.a;
				var newId = A2(
					$author$project$Main$uniqueId,
					function (id) {
						return A2(
							$elm$core$List$any,
							function (s) {
								return _Utils_eq(s.bl, id);
							},
							p.b_);
					},
					'shot_' + $elm$core$String$fromInt(
						$elm$core$List$length(p.b_) + 1));
				var firstChar = $elm$core$List$head(
					A2(
						$elm$core$List$filter,
						function (r) {
							return r.bd === 'character';
						},
						p.bY));
				var refs = function () {
					if (!firstChar.$) {
						var r = firstChar.a;
						return _List_fromArray(
							[
								_Utils_Tuple2('subject_1', r.aY)
							]);
					} else {
						return _List_Nil;
					}
				}();
				var shot = A2($author$project$Types$newShot, newId, refs);
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							e: '',
							a: _Utils_update(
								p,
								{
									b_: _Utils_ap(
										p.b_,
										_List_fromArray(
											[shot]))
								}),
							h: newId
						}),
					$elm$core$Platform$Cmd$none);
			case 4:
				var id = msg.a;
				if ($elm$core$List$length(model.a.b_) <= 1) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var p = model.a;
					var remaining = A2(
						$elm$core$List$filter,
						function (s) {
							return !_Utils_eq(s.bl, id);
						},
						p.b_);
					var nextId = _Utils_eq(model.h, id) ? A2(
						$elm$core$Maybe$withDefault,
						'',
						A2(
							$elm$core$Maybe$map,
							function ($) {
								return $.bl;
							},
							$elm$core$List$head(remaining))) : model.h;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								e: '',
								a: _Utils_update(
									p,
									{b_: remaining}),
								h: nextId
							}),
						$elm$core$Platform$Cmd$none);
				}
			case 5:
				var t = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{L: t}),
					$elm$core$Platform$Cmd$none);
			case 6:
				var t = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: '', Z: t}),
					$elm$core$Platform$Cmd$none);
			case 7:
				var _v2 = A2($author$project$Main$findShot, model.h, model.a.b_);
				if (!_v2.$) {
					var shot = _v2.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{e: 'prompt'}),
						$author$project$Main$copyToClipboard(
							A2($author$project$Compiler$compileShot, model.a.bY, shot).Y));
				} else {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				}
			case 8:
				var _v3 = A2($author$project$Main$findShot, model.h, model.a.b_);
				if (!_v3.$) {
					var shot = _v3.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{e: 'lojban'}),
						$author$project$Main$copyToClipboard(
							A2(
								$elm$core$String$join,
								'\n',
								A2($author$project$Compiler$compileShot, model.a.bY, shot).a_)));
				} else {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				}
			case 9:
				var _v4 = A2($author$project$Main$findShot, model.h, model.a.b_);
				if (!_v4.$) {
					var shot = _v4.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{e: 'ast'}),
						$author$project$Main$copyToClipboard(
							$author$project$JsonUtil$pretty(
								$author$project$Types$encodeShotJ(shot))));
				} else {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				}
			case 10:
				var compiled = $author$project$Compiler$compileAll(model.a);
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: 'batch'}),
					$author$project$Main$copyToClipboard(
						A2(
							$elm$core$String$join,
							'\n\n---\n\n',
							A2(
								$elm$core$List$map,
								function (_v5) {
									var c = _v5.b;
									return c.Y;
								},
								compiled))));
			case 11:
				var txt = msg.a;
				var key = msg.b;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: key}),
					$author$project$Main$copyToClipboard(txt));
			case 12:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: 'export'}),
					$author$project$Main$downloadFile(
						{
							at: $author$project$JsonUtil$pretty(
								$author$project$Types$encodeProjectJ(model.a)),
							av: $author$project$Main$safeFilename(model.a.ad) + '.json',
							ay: 'application/json'
						}));
			case 13:
				var compiled = $author$project$Compiler$compileAll(model.a);
				var batchJ = $author$project$JsonUtil$JObj(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'title',
							$author$project$JsonUtil$JStr(model.a.ad)),
							_Utils_Tuple2(
							'compiled',
							$author$project$JsonUtil$JArr(
								A2(
									$elm$core$List$map,
									function (_v6) {
										var c = _v6.b;
										return $author$project$JsonUtil$JObj(
											_List_fromArray(
												[
													_Utils_Tuple2(
													'shot_id',
													$author$project$JsonUtil$JStr(c.bk)),
													_Utils_Tuple2(
													'prompt',
													$author$project$JsonUtil$JStr(c.Y)),
													_Utils_Tuple2(
													'duration_sec',
													$author$project$JsonUtil$JNum(c.aQ)),
													_Utils_Tuple2(
													'dialog',
													$author$project$JsonUtil$JStr(c.aP)),
													_Utils_Tuple2(
													'ref_ids',
													$author$project$JsonUtil$JArr(
														A2($elm$core$List$map, $author$project$JsonUtil$JStr, c.bc))),
													_Utils_Tuple2(
													'debug_lojban_beats',
													$author$project$JsonUtil$JArr(
														A2($elm$core$List$map, $author$project$JsonUtil$JStr, c.a_))),
													_Utils_Tuple2(
													'music_prompt',
													$author$project$JsonUtil$JStr(c.a2)),
													_Utils_Tuple2(
													'music_duration',
													$author$project$JsonUtil$JNum(c.a1))
												]));
									},
									compiled)))
						]));
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: 'batchdl'}),
					$author$project$Main$downloadFile(
						{
							at: $author$project$JsonUtil$pretty(batchJ),
							av: $author$project$Main$safeFilename(model.a.ad) + '_batch.json',
							ay: 'application/json'
						}));
			case 14:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							C: $author$project$JsonUtil$pretty(
								$author$project$Types$encodeProjectJ(model.a)),
							q: '',
							z: true
						}),
					$elm$core$Platform$Cmd$none);
			case 15:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{q: '', z: false}),
					$elm$core$Platform$Cmd$none);
			case 16:
				var s = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{C: s, q: ''}),
					$elm$core$Platform$Cmd$none);
			case 17:
				var _v7 = A2($elm$json$Json$Decode$decodeString, $author$project$Types$decodeProject, model.C);
				if (!_v7.$) {
					var p = _v7.a;
					if ($elm$core$List$isEmpty(p.b_)) {
						return _Utils_Tuple2(
							_Utils_update(
								model,
								{q: '專案中沒有任何 shots，請確認 JSON 格式。'}),
							$elm$core$Platform$Cmd$none);
					} else {
						var firstId = A2(
							$elm$core$Maybe$withDefault,
							'',
							A2(
								$elm$core$Maybe$map,
								function ($) {
									return $.bl;
								},
								$elm$core$List$head(p.b_)));
						return _Utils_Tuple2(
							_Utils_update(
								model,
								{e: 'import', q: '', a: p, h: firstId, z: false}),
							$elm$core$Platform$Cmd$none);
					}
				} else {
					var err = _v7.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								q: $elm$json$Json$Decode$errorToString(err)
							}),
						$elm$core$Platform$Cmd$none);
				}
			case 18:
				return _Utils_Tuple2(
					model,
					$author$project$Main$pickFile(0));
			case 19:
				var content = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{C: content, q: '', z: true}),
					$elm$core$Platform$Cmd$none);
			case 20:
				var content = msg.a;
				if ($elm$core$String$isEmpty(content)) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var _v8 = A2($elm$json$Json$Decode$decodeString, $author$project$Types$decodeProject, content);
					if (!_v8.$) {
						var p = _v8.a;
						if ($elm$core$List$isEmpty(p.b_)) {
							return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
						} else {
							var firstId = A2(
								$elm$core$Maybe$withDefault,
								'',
								A2(
									$elm$core$Maybe$map,
									function ($) {
										return $.bl;
									},
									$elm$core$List$head(p.b_)));
							return _Utils_Tuple2(
								_Utils_update(
									model,
									{a: p, h: firstId}),
								$elm$core$Platform$Cmd$none);
						}
					} else {
						return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
					}
				}
			case 21:
				var p = $author$project$Sample$defaultProject;
				var firstId = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.bl;
						},
						$elm$core$List$head(p.b_)));
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: '', q: '', a: p, h: firstId, z: false}),
					$elm$core$Platform$Cmd$none);
			case 22:
				var newId = msg.a;
				var updated = A2(
					$author$project$Main$updateSelectedShot,
					function (s) {
						return _Utils_update(
							s,
							{bl: newId});
					},
					model);
				return _Utils_Tuple2(
					_Utils_update(
						updated,
						{e: '', h: newId}),
					$elm$core$Platform$Cmd$none);
			case 23:
				var s = msg.a;
				var n = A2(
					$elm$core$Maybe$withDefault,
					0,
					$elm$core$String$toFloat(s));
				return _Utils_Tuple2(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							return _Utils_update(
								shot,
								{bD: n});
						},
						model),
					$elm$core$Platform$Cmd$none);
			case 24:
				var field = msg.a;
				var val = msg.b;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var gc = shot.aw;
							var gcNext = function () {
								switch (field) {
									case 'clean_frame_prefix':
										return _Utils_update(
											gc,
											{aM: val});
									case 'style':
										return _Utils_update(
											gc,
											{b2: val});
									case 'lighting':
										return _Utils_update(
											gc,
											{bN: val});
									default:
										return gc;
								}
							}();
							return _Utils_update(
								shot,
								{aw: gcNext});
						},
						model));
			case 25:
				var field = msg.a;
				var val = msg.b;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var at = shot.by;
							var atNext = function () {
								switch (field) {
									case 'soundscape':
										return _Utils_update(
											at,
											{b$: val});
									case 'accent_rule':
										return _Utils_update(
											at,
											{aI: val});
									case 'music_prompt':
										return _Utils_update(
											at,
											{bS: val});
									case 'music_duration':
										return _Utils_update(
											at,
											{
												bR: A2(
													$elm$core$Maybe$withDefault,
													0,
													$elm$core$String$toFloat(val))
											});
									default:
										return at;
								}
							}();
							return _Utils_update(
								shot,
								{by: atNext});
						},
						model));
			case 26:
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var newId = A2(
								$author$project$Main$uniqueId,
								function (id) {
									return A2(
										$elm$core$List$any,
										function (b) {
											return _Utils_eq(b.bz, id);
										},
										shot.ar);
								},
								'beat_' + $elm$core$String$fromInt(
									$elm$core$List$length(shot.ar) + 1));
							var beat = _Utils_update(
								$author$project$Types$emptyBeat,
								{bz: newId, b4: '00:00-00:02'});
							return _Utils_update(
								shot,
								{
									ar: _Utils_ap(
										shot.ar,
										_List_fromArray(
											[beat]))
								});
						},
						model));
			case 27:
				var beatId = msg.a;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							return _Utils_update(
								shot,
								{
									ar: A2(
										$elm$core$List$filter,
										function (b) {
											return !_Utils_eq(b.bz, beatId);
										},
										shot.ar)
								});
						},
						model));
			case 28:
				var beatId = msg.a;
				var t = msg.b;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{b4: t});
						},
						model));
			case 29:
				var beatId = msg.a;
				var field = msg.b;
				var val = msg.c;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							var c = b.as;
							var cNext = function () {
								switch (field) {
									case 'framing':
										return _Utils_update(
											c,
											{bG: val});
									case 'movement':
										return _Utils_update(
											c,
											{a0: val});
									default:
										return c;
								}
							}();
							return _Utils_update(
								b,
								{as: cNext});
						},
						model));
			case 30:
				var beatId = msg.a;
				var mv = msg.b;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{bP: mv});
						},
						model));
			case 31:
				var beatId = msg.a;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var firstSubject = A2(
								$elm$core$Maybe$map,
								$elm$core$Tuple$first,
								$elm$core$List$head(
									A2(
										$elm$core$List$filter,
										function (_v13) {
											var k = _v13.a;
											return !A2($elm$core$String$startsWith, 'audio_', k);
										},
										shot.be)));
							var defaultSlots = function () {
								if (!firstSubject.$) {
									var k = firstSubject.a;
									return A2(
										$elm$core$Dict$singleton,
										'x1',
										_Utils_update(
											$author$project$Types$emptySlot,
											{al: 'ref', P: k}));
								} else {
									return $elm$core$Dict$empty;
								}
							}();
							var addTo = function (b) {
								if (_Utils_eq(b.bz, beatId)) {
									var connector = $elm$core$List$isEmpty(b.ah) ? '' : 'gi\'e';
									var action = {aN: connector, aB: 'sanli', _: defaultSlots};
									return _Utils_update(
										b,
										{
											ah: _Utils_ap(
												b.ah,
												_List_fromArray(
													[action]))
										});
								} else {
									return b;
								}
							};
							return _Utils_update(
								shot,
								{
									ar: A2($elm$core$List$map, addTo, shot.ar)
								});
						},
						model));
			case 32:
				var beatId = msg.a;
				var idx = msg.b;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{
									ah: A2($author$project$Main$removeAt, idx, b.ah)
								});
						},
						model));
			case 33:
				var beatId = msg.a;
				var idx = msg.b;
				var val = msg.c;
				var newVal = (val === '__custom__') ? 'custom' : ($elm$core$String$isEmpty(val) ? 'custom' : val);
				var changeSelbri = function (action) {
					return _Utils_eq(action.aB, newVal) ? action : _Utils_update(
						action,
						{
							aB: newVal,
							_: function () {
								var _v14 = A2($elm$core$Dict$get, 'x1', action._);
								if (!_v14.$) {
									var x1 = _v14.a;
									return ((x1.al === 'empty') && ($elm$core$String$isEmpty(x1.bQ) && $elm$core$String$isEmpty(x1.bW))) ? $elm$core$Dict$empty : A2(
										$elm$core$Dict$singleton,
										'x1',
										_Utils_update(
											x1,
											{bQ: '', bW: ''}));
								} else {
									return $elm$core$Dict$empty;
								}
							}()
						});
				};
				return $author$project$Main$noCmd(
					A4($author$project$Main$updateAction, beatId, idx, changeSelbri, model));
			case 34:
				var beatId = msg.a;
				var idx = msg.b;
				var val = msg.c;
				return $author$project$Main$noCmd(
					A4(
						$author$project$Main$updateAction,
						beatId,
						idx,
						function (a) {
							return _Utils_update(
								a,
								{aN: val});
						},
						model));
			case 35:
				var beatId = msg.a;
				var idx = msg.b;
				var slotName = msg.c;
				var kind = msg.d;
				return $author$project$Main$noCmd(
					A5(
						$author$project$Main$updateSlot,
						beatId,
						idx,
						slotName,
						function (old) {
							return (kind === 'empty') ? _Utils_update(
								old,
								{bv: 0, aK: _List_Nil, au: '', bH: '', al: 'empty', V: '', bm: '', P: '', ab: ''}) : (_Utils_eq(old.al, kind) ? old : _Utils_update(
								$author$project$Types$emptySlot,
								{al: kind, bM: 'zh', bQ: old.bQ, bW: old.bW}));
						},
						model));
			case 36:
				var beatId = msg.a;
				var idx = msg.b;
				var slotName = msg.c;
				var field = msg.d;
				var val = msg.e;
				return $author$project$Main$noCmd(
					A5(
						$author$project$Main$updateSlot,
						beatId,
						idx,
						slotName,
						function (old) {
							switch (field) {
								case 'target':
									return _Utils_update(
										old,
										{P: val});
								case 'text':
									return _Utils_update(
										old,
										{ab: val});
								case 'lang':
									return _Utils_update(
										old,
										{bM: val});
								case 'en':
									return _Utils_update(
										old,
										{au: val});
								case 'lojban':
									return _Utils_update(
										old,
										{V: val});
								case 'attrs':
									return _Utils_update(
										old,
										{
											aK: $author$project$Main$splitAttrs(val)
										});
								case 'motion':
									return _Utils_update(
										old,
										{bQ: val});
								case 'op':
									return _Utils_update(
										old,
										{bW: val});
								default:
									return old;
							}
						},
						model));
			case 37:
				var beatId = msg.a;
				var idx = msg.b;
				var slotName = msg.c;
				var key = msg.d;
				if ($elm$core$String$isEmpty(key)) {
					return $author$project$Main$noCmd(
						A5(
							$author$project$Main$updateSlot,
							beatId,
							idx,
							slotName,
							function (old) {
								return _Utils_update(
									old,
									{bv: 0, bH: '', al: 'empty', bm: ''});
							},
							model));
				} else {
					var _v16 = $author$project$Main$parseCandidateKey(key);
					var fromBeat = _v16.a;
					var ai = _v16.b;
					var sName = _v16.c;
					return $author$project$Main$noCmd(
						A5(
							$author$project$Main$updateSlot,
							beatId,
							idx,
							slotName,
							function (old) {
								return _Utils_update(
									old,
									{bv: ai, bH: fromBeat, al: 'ref_slot', bm: sName});
							},
							model));
				}
			case 38:
				var beatId = msg.a;
				var val = msg.b;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{bO: val});
						},
						model));
			case 39:
				var beatId = msg.a;
				var on = msg.b;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var firstSubject = A2(
								$elm$core$Maybe$withDefault,
								'',
								A2(
									$elm$core$Maybe$map,
									$elm$core$Tuple$first,
									$elm$core$List$head(
										A2(
											$elm$core$List$filter,
											function (_v18) {
												var k = _v18.a;
												return !A2($elm$core$String$startsWith, 'audio_', k);
											},
											shot.be))));
							var firstAudio = A2(
								$elm$core$Maybe$withDefault,
								'',
								A2(
									$elm$core$Maybe$map,
									$elm$core$Tuple$first,
									$elm$core$List$head(
										A2(
											$elm$core$List$filter,
											function (_v17) {
												var k = _v17.a;
												return A2($elm$core$String$startsWith, 'audio_', k);
											},
											shot.be))));
							return _Utils_update(
								shot,
								{
									ar: A2(
										$elm$core$List$map,
										function (b) {
											return _Utils_eq(b.bz, beatId) ? _Utils_update(
												b,
												{
													bx: on ? $elm$core$Maybe$Just(
														{b0: firstSubject, b8: firstAudio}) : $elm$core$Maybe$Nothing
												}) : b;
										},
										shot.ar)
								});
						},
						model));
			case 40:
				var beatId = msg.a;
				var field = msg.b;
				var val = msg.c;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{
									bx: A2(
										$elm$core$Maybe$map,
										function (ab) {
											switch (field) {
												case 'speaker_ref':
													return _Utils_update(
														ab,
														{b0: val});
												case 'voice_ref':
													return _Utils_update(
														ab,
														{b8: val});
												default:
													return ab;
											}
										},
										b.bx)
								});
						},
						model));
			case 41:
				var beatId = msg.a;
				var on = msg.b;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{
									a4: on ? $elm$core$Maybe$Just(
										{bh: 'visible on-screen text', ab: ''}) : $elm$core$Maybe$Nothing
								});
						},
						model));
			case 42:
				var beatId = msg.a;
				var field = msg.b;
				var val = msg.c;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{
									a4: A2(
										$elm$core$Maybe$map,
										function (ost) {
											switch (field) {
												case 'text':
													return _Utils_update(
														ost,
														{ab: val});
												case 'render_mode':
													return _Utils_update(
														ost,
														{bh: val});
												default:
													return ost;
											}
										},
										b.a4)
								});
						},
						model));
			case 43:
				var beatId = msg.a;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var target = A2(
								$elm$core$Maybe$withDefault,
								'',
								A2(
									$elm$core$Maybe$map,
									$elm$core$Tuple$first,
									$elm$core$List$head(
										A2(
											$elm$core$List$filter,
											function (_v21) {
												var k = _v21.a;
												return !A2($elm$core$String$startsWith, 'audio_', k);
											},
											shot.be))));
							var addTo = function (b) {
								return _Utils_eq(b.bz, beatId) ? _Utils_update(
									b,
									{
										b1: _Utils_ap(
											b.b1,
											_List_fromArray(
												[
													{aT: '', P: target, b6: ''}
												]))
									}) : b;
							};
							return _Utils_update(
								shot,
								{
									ar: A2($elm$core$List$map, addTo, shot.ar)
								});
						},
						model));
			case 44:
				var beatId = msg.a;
				var idx = msg.b;
				var field = msg.c;
				var val = msg.d;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{
									b1: A2(
										$elm$core$List$indexedMap,
										F2(
											function (i, eff) {
												if (_Utils_eq(i, idx)) {
													switch (field) {
														case 'target':
															return _Utils_update(
																eff,
																{P: val});
														case 'field':
															return _Utils_update(
																eff,
																{aT: val});
														case 'value':
															return _Utils_update(
																eff,
																{b6: val});
														default:
															return eff;
													}
												} else {
													return eff;
												}
											}),
										b.b1)
								});
						},
						model));
			case 45:
				var beatId = msg.a;
				var idx = msg.b;
				return $author$project$Main$noCmd(
					A3(
						$author$project$Main$updateBeat,
						beatId,
						function (b) {
							return _Utils_update(
								b,
								{
									b1: A2($author$project$Main$removeAt, idx, b.b1)
								});
						},
						model));
			case 46:
				var v = msg.a;
				return $elm$core$String$isEmpty(v) ? _Utils_Tuple2(
					_Utils_update(
						model,
						{D: ''}),
					$elm$core$Platform$Cmd$none) : $author$project$Main$noCmd(
					A2($author$project$Main$mountRef, v, model));
			case 47:
				var refId = msg.a;
				return $author$project$Main$noCmd(
					A2($author$project$Main$mountRef, refId, model));
			case 48:
				var refKey = msg.a;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							return _Utils_update(
								shot,
								{
									bL: A2($elm$core$Dict$remove, refKey, shot.bL),
									be: A2(
										$elm$core$List$filter,
										function (_v23) {
											var k = _v23.a;
											return !_Utils_eq(k, refKey);
										},
										shot.be)
								});
						},
						model));
			case 49:
				var refKey = msg.a;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var states = A2(
								$elm$core$Maybe$withDefault,
								$elm$core$Dict$empty,
								A2($elm$core$Dict$get, refKey, shot.bL));
							var newKey = A2(
								$author$project$Main$uniqueId,
								function (k) {
									return A2($elm$core$Dict$member, k, states);
								},
								'state');
							return _Utils_update(
								shot,
								{
									bL: A3(
										$elm$core$Dict$insert,
										refKey,
										A3($elm$core$Dict$insert, newKey, '', states),
										shot.bL)
								});
						},
						model));
			case 50:
				var refKey = msg.a;
				var oldKey = msg.b;
				var field = msg.c;
				var val = msg.d;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var states = A2(
								$elm$core$Maybe$withDefault,
								$elm$core$Dict$empty,
								A2($elm$core$Dict$get, refKey, shot.bL));
							var statesNext = function () {
								switch (field) {
									case 'key':
										if (_Utils_eq(oldKey, val)) {
											return states;
										} else {
											var existing = A2(
												$elm$core$Maybe$withDefault,
												'',
												A2($elm$core$Dict$get, oldKey, states));
											return A3(
												$elm$core$Dict$insert,
												val,
												existing,
												A2($elm$core$Dict$remove, oldKey, states));
										}
									case 'value':
										return A3($elm$core$Dict$insert, oldKey, val, states);
									default:
										return states;
								}
							}();
							return _Utils_update(
								shot,
								{
									bL: A3($elm$core$Dict$insert, refKey, statesNext, shot.bL)
								});
						},
						model));
			case 51:
				var refKey = msg.a;
				var key = msg.b;
				return $author$project$Main$noCmd(
					A2(
						$author$project$Main$updateSelectedShot,
						function (shot) {
							var states = A2(
								$elm$core$Maybe$withDefault,
								$elm$core$Dict$empty,
								A2($elm$core$Dict$get, refKey, shot.bL));
							return _Utils_update(
								shot,
								{
									bL: A3(
										$elm$core$Dict$insert,
										refKey,
										A2($elm$core$Dict$remove, key, states),
										shot.bL)
								});
						},
						model));
			case 52:
				var p = model.a;
				var newId = A2(
					$author$project$Main$uniqueId,
					function (id) {
						return A2(
							$elm$core$List$any,
							function (r) {
								return _Utils_eq(r.aY, id);
							},
							p.bY);
					},
					'ref_' + $elm$core$String$fromInt(
						$elm$core$List$length(p.bY) + 1));
				var newRef = {aY: newId, bT: '新資產', Y: '', bd: 'character'};
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							a: _Utils_update(
								p,
								{
									bY: _Utils_ap(
										p.bY,
										_List_fromArray(
											[newRef]))
								})
						}),
					$elm$core$Platform$Cmd$none);
			case 53:
				var idx = msg.a;
				var field = msg.b;
				var val = msg.c;
				var updateRef = F2(
					function (i, r) {
						if (_Utils_eq(i, idx)) {
							switch (field) {
								case 'name':
									return _Utils_update(
										r,
										{bT: val});
								case 'ref_type':
									return _Utils_update(
										r,
										{bd: val});
								case 'prompt':
									return _Utils_update(
										r,
										{Y: val});
								default:
									return r;
							}
						} else {
							return r;
						}
					});
				var p = model.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							a: _Utils_update(
								p,
								{
									bY: A2($elm$core$List$indexedMap, updateRef, p.bY)
								})
						}),
					$elm$core$Platform$Cmd$none);
			default:
				var idx = msg.a;
				var p = model.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							a: _Utils_update(
								p,
								{
									bY: A2($author$project$Main$removeAt, idx, p.bY)
								})
						}),
					$elm$core$Platform$Cmd$none);
		}
	});
var $author$project$Main$update = F2(
	function (msg, model) {
		var _v0 = A2($author$project$Main$updateInner, msg, model);
		var newModel = _v0.a;
		var cmd = _v0.b;
		return _Utils_Tuple2(
			newModel,
			$elm$core$Platform$Cmd$batch(
				_List_fromArray(
					[
						cmd,
						$author$project$Main$saveLocal(
						$author$project$JsonUtil$encodeCompact(
							$author$project$Types$encodeProjectJ(newModel.a)))
					])));
	});
var $elm$html$Html$Attributes$stringProperty = F2(
	function (key, string) {
		return A2(
			_VirtualDom_property,
			key,
			$elm$json$Json$Encode$string(string));
	});
var $elm$html$Html$Attributes$class = $elm$html$Html$Attributes$stringProperty('className');
var $elm$html$Html$div = _VirtualDom_node('div');
var $elm$virtual_dom$VirtualDom$text = _VirtualDom_text;
var $elm$html$Html$text = $elm$virtual_dom$VirtualDom$text;
var $author$project$Main$AddBeat = {$: 26};
var $elm$html$Html$button = _VirtualDom_node('button');
var $author$project$Main$formatNum = function (n) {
	return _Utils_eq(
		n,
		$elm$core$Basics$floor(n)) ? $elm$core$String$fromInt(
		$elm$core$Basics$floor(n)) : $elm$core$String$fromFloat(n);
};
var $elm$html$Html$h2 = _VirtualDom_node('h2');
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
var $elm$html$Html$p = _VirtualDom_node('p');
var $elm$html$Html$span = _VirtualDom_node('span');
var $author$project$Main$AddAction = function (a) {
	return {$: 31, a: a};
};
var $author$project$Main$DeleteBeat = function (a) {
	return {$: 27, a: a};
};
var $author$project$Main$SetLocationRef = F2(
	function (a, b) {
		return {$: 30, a: a, b: b};
	});
var $author$project$Main$ToggleLipsClosed = F2(
	function (a, b) {
		return {$: 38, a: a, b: b};
	});
var $author$project$Main$UpdateBeatTime = F2(
	function (a, b) {
		return {$: 28, a: a, b: b};
	});
var $author$project$Main$UpdateCamera = F3(
	function (a, b, c) {
		return {$: 29, a: a, b: b, c: c};
	});
var $author$project$Main$cameraFramingOptions = _List_fromArray(
	[
		_Utils_Tuple2('Wide shot', 'Wide shot 遠景'),
		_Utils_Tuple2('Full shot', 'Full shot 全景'),
		_Utils_Tuple2('Medium shot', 'Medium shot 中景'),
		_Utils_Tuple2('Medium close-up', 'Medium close-up 中近景'),
		_Utils_Tuple2('Close-up', 'Close-up 特寫'),
		_Utils_Tuple2('Extreme close-up', 'Extreme close-up 大特寫'),
		_Utils_Tuple2('Insert close-up', 'Insert close-up 插入特寫'),
		_Utils_Tuple2('Over-the-shoulder shot', 'Over-the-shoulder shot 過肩'),
		_Utils_Tuple2('Low-angle shot', 'Low-angle shot 低角度'),
		_Utils_Tuple2('High-angle shot', 'High-angle shot 俯角')
	]);
var $author$project$Main$cameraMovementOptions = _List_fromArray(
	[
		_Utils_Tuple2('static', 'static 固定'),
		_Utils_Tuple2('slow push-in', 'slow push-in 緩推'),
		_Utils_Tuple2('slow pull-out', 'slow pull-out 緩拉'),
		_Utils_Tuple2('handheld', 'handheld 手持'),
		_Utils_Tuple2('pan left', 'pan left 左搖'),
		_Utils_Tuple2('pan right', 'pan right 右搖'),
		_Utils_Tuple2('tilt up', 'tilt up 上搖'),
		_Utils_Tuple2('tilt down', 'tilt down 下搖'),
		_Utils_Tuple2('tracking shot', 'tracking shot 跟拍'),
		_Utils_Tuple2('rack focus', 'rack focus 移焦')
	]);
var $elm$html$Html$Attributes$boolProperty = F2(
	function (key, bool) {
		return A2(
			_VirtualDom_property,
			key,
			$elm$json$Json$Encode$bool(bool));
	});
var $elm$html$Html$Attributes$checked = $elm$html$Html$Attributes$boolProperty('checked');
var $elm$html$Html$code = _VirtualDom_node('code');
var $elm$html$Html$h4 = _VirtualDom_node('h4');
var $elm$html$Html$input = _VirtualDom_node('input');
var $elm$html$Html$label = _VirtualDom_node('label');
var $author$project$Main$maybeFromString = function (s) {
	return $elm$core$String$isEmpty(s) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(s);
};
var $elm$json$Json$Decode$at = F2(
	function (fields, decoder) {
		return A3($elm$core$List$foldr, $elm$json$Json$Decode$field, decoder, fields);
	});
var $elm$html$Html$Events$targetChecked = A2(
	$elm$json$Json$Decode$at,
	_List_fromArray(
		['target', 'checked']),
	$elm$json$Json$Decode$bool);
var $elm$html$Html$Events$onCheck = function (tagger) {
	return A2(
		$elm$html$Html$Events$on,
		'change',
		A2($elm$json$Json$Decode$map, tagger, $elm$html$Html$Events$targetChecked));
};
var $elm$html$Html$Events$alwaysStop = function (x) {
	return _Utils_Tuple2(x, true);
};
var $elm$virtual_dom$VirtualDom$MayStopPropagation = function (a) {
	return {$: 1, a: a};
};
var $elm$html$Html$Events$stopPropagationOn = F2(
	function (event, decoder) {
		return A2(
			$elm$virtual_dom$VirtualDom$on,
			event,
			$elm$virtual_dom$VirtualDom$MayStopPropagation(decoder));
	});
var $elm$html$Html$Events$targetValue = A2(
	$elm$json$Json$Decode$at,
	_List_fromArray(
		['target', 'value']),
	$elm$json$Json$Decode$string);
var $elm$html$Html$Events$onInput = function (tagger) {
	return A2(
		$elm$html$Html$Events$stopPropagationOn,
		'input',
		A2(
			$elm$json$Json$Decode$map,
			$elm$html$Html$Events$alwaysStop,
			A2($elm$json$Json$Decode$map, tagger, $elm$html$Html$Events$targetValue)));
};
var $elm$html$Html$Attributes$placeholder = $elm$html$Html$Attributes$stringProperty('placeholder');
var $author$project$Main$onSelect = function (tagger) {
	return A2(
		$elm$html$Html$Events$on,
		'change',
		A2(
			$elm$json$Json$Decode$map,
			tagger,
			A2(
				$elm$json$Json$Decode$at,
				_List_fromArray(
					['target', 'value']),
				$elm$json$Json$Decode$string)));
};
var $elm$html$Html$option = _VirtualDom_node('option');
var $elm$html$Html$select = _VirtualDom_node('select');
var $elm$html$Html$Attributes$selected = $elm$html$Html$Attributes$boolProperty('selected');
var $elm$html$Html$Attributes$value = $elm$html$Html$Attributes$stringProperty('value');
var $author$project$Main$selectBox = F4(
	function (cls, current, opts, toMsg) {
		return A2(
			$elm$html$Html$select,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('select ' + cls),
					$elm$html$Html$Attributes$value(current),
					$author$project$Main$onSelect(toMsg)
				]),
			A2(
				$elm$core$List$map,
				function (_v0) {
					var v = _v0.a;
					var l = _v0.b;
					return A2(
						$elm$html$Html$option,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$value(v),
								$elm$html$Html$Attributes$selected(
								_Utils_eq(v, current))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(l)
							]));
				},
				opts));
	});
var $elm$html$Html$Attributes$title = $elm$html$Html$Attributes$stringProperty('title');
var $elm$html$Html$Attributes$type_ = $elm$html$Html$Attributes$stringProperty('type');
var $author$project$Main$DeleteAction = F2(
	function (a, b) {
		return {$: 32, a: a, b: b};
	});
var $author$project$Main$UpdateActionConnector = F3(
	function (a, b, c) {
		return {$: 34, a: a, b: b, c: c};
	});
var $author$project$Main$UpdateActionSelbri = F3(
	function (a, b, c) {
		return {$: 33, a: a, b: b, c: c};
	});
var $author$project$Main$UpdateSlotField = F5(
	function (a, b, c, d, e) {
		return {$: 36, a: a, b: b, c: c, d: d, e: e};
	});
var $author$project$Lexicon$categoryOrder = _List_fromArray(
	['motion', 'spatial', 'posture', 'gaze', 'perception', 'manipulation', 'interaction', 'wardrobe', 'action', 'state', 'dialogue', 'event', 'weather', 'lighting']);
var $author$project$Main$connectorOptions = _List_fromArray(
	[
		_Utils_Tuple2('', '起始 bridi'),
		_Utils_Tuple2('gi\'e', 'gi\'e（並列 and，共用主詞）'),
		_Utils_Tuple2('ba', 'ba（順接 then）')
	]);
var $author$project$Lexicon$entries = _List_fromArray(
	[
		{
		b: 'motion',
		aB: 'klama',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '移動者'),
				_Utils_Tuple2('x2', '目的地'),
				_Utils_Tuple2('x3', '出發地'),
				_Utils_Tuple2('x4', '路線'),
				_Utils_Tuple2('x5', '交通工具')
			]),
		c: _List_Nil,
		d: '前往／移動'
	},
		{
		b: 'motion',
		aB: 'xruti',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '返回者'),
				_Utils_Tuple2('x2', '返回目標'),
				_Utils_Tuple2('x3', '起點')
			]),
		c: _List_Nil,
		d: '返回／折返'
	},
		{
		b: 'motion',
		aB: 'klaji',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '步行者'),
				_Utils_Tuple2('x2', '路徑／地面')
			]),
		c: _List_Nil,
		d: '走／步行'
	},
		{
		b: 'motion',
		aB: 'bajra',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '奔跑者'),
				_Utils_Tuple2('x2', '路徑'),
				_Utils_Tuple2('x3', '步態')
			]),
		c: _List_Nil,
		d: '跑／奔跑'
	},
		{
		b: 'spatial',
		aB: 'cpana',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '上方物體'),
				_Utils_Tuple2('x2', '支撐面'),
				_Utils_Tuple2('x3', '接觸點')
			]),
		c: _List_Nil,
		d: '位於上方／覆蓋'
	},
		{
		b: 'posture',
		aB: 'sanli',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '站立者'),
				_Utils_Tuple2('x2', '支撐面')
			]),
		c: _List_Nil,
		d: '站立／站起'
	},
		{
		b: 'posture',
		aB: 'zutse',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '就座者'),
				_Utils_Tuple2('x2', '座椅／平面')
			]),
		c: _List_Nil,
		d: '坐下／就座'
	},
		{
		b: 'posture',
		aB: 'vreta',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '躺臥者'),
				_Utils_Tuple2('x2', '支撐物')
			]),
		c: _List_Nil,
		d: '躺臥／倚靠'
	},
		{
		b: 'gaze',
		aB: 'catlu',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '注視者'),
				_Utils_Tuple2('x2', '注視目標'),
				_Utils_Tuple2('x3', '視線方向')
			]),
		c: _List_Nil,
		d: '注視／望向'
	},
		{
		b: 'perception',
		aB: 'viska',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '觀看者'),
				_Utils_Tuple2('x2', '被看見事物'),
				_Utils_Tuple2('x3', '觀測條件')
			]),
		c: _List_Nil,
		d: '看見／察覺'
	},
		{
		b: 'perception',
		aB: 'zgana',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '觀察者'),
				_Utils_Tuple2('x2', '被觀察事件或物')
			]),
		c: _List_Nil,
		d: '觀察／盯梢'
	},
		{
		b: 'manipulation',
		aB: 'tirxu',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '推動者'),
				_Utils_Tuple2('x2', '被推物'),
				_Utils_Tuple2('x3', '方向')
			]),
		c: _List_Nil,
		d: '推開／推向'
	},
		{
		b: 'manipulation',
		aB: 'radno',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '拉扯者'),
				_Utils_Tuple2('x2', '被拉物'),
				_Utils_Tuple2('x3', '方向')
			]),
		c: _List_Nil,
		d: '拉／拽'
	},
		{
		b: 'manipulation',
		aB: 'lebna',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '抓起者'),
				_Utils_Tuple2('x2', '物品'),
				_Utils_Tuple2('x3', '來源位置')
			]),
		c: _List_fromArray(
			['prop_in_hand']),
		d: '拿起／抓起'
	},
		{
		b: 'manipulation',
		aB: 'punji',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '放置者'),
				_Utils_Tuple2('x2', '物品'),
				_Utils_Tuple2('x3', '放置位置')
			]),
		c: _List_fromArray(
			['prop_in_hand']),
		d: '放置／放下'
	},
		{
		b: 'interaction',
		aB: 'dunda',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '給予者'),
				_Utils_Tuple2('x2', '物品'),
				_Utils_Tuple2('x3', '接收者')
			]),
		c: _List_Nil,
		d: '給予／遞交'
	},
		{
		b: 'wardrobe',
		aB: 'dasni',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '穿戴者'),
				_Utils_Tuple2('x2', '衣物'),
				_Utils_Tuple2('x3', '內搭／部位')
			]),
		c: _List_fromArray(
			['wardrobe']),
		d: '穿戴／穿上'
	},
		{
		b: 'manipulation',
		aB: 'kargau',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '操作者'),
				_Utils_Tuple2('x2', '裝置／門／抽屜'),
				_Utils_Tuple2('x3', '操作方式')
			]),
		c: _List_fromArray(
			['drawer_state', 'door_state']),
		d: '開關／操控'
	},
		{
		b: 'action',
		aB: 'tcidu',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '閱讀者'),
				_Utils_Tuple2('x2', '文本／書頁'),
				_Utils_Tuple2('x3', '來源')
			]),
		c: _List_Nil,
		d: '閱讀／檢視'
	},
		{
		b: 'action',
		aB: 'ciska',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '書寫者'),
				_Utils_Tuple2('x2', '內容'),
				_Utils_Tuple2('x3', '載體'),
				_Utils_Tuple2('x4', '工具')
			]),
		c: _List_Nil,
		d: '書寫／紀錄'
	},
		{
		b: 'state',
		aB: 'sisti',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '主體'),
				_Utils_Tuple2('x2', '停止的動作或物')
			]),
		c: _List_Nil,
		d: '停止／停下'
	},
		{
		b: 'dialogue',
		aB: 'tavla',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '說話者'),
				_Utils_Tuple2('x2', '內容／台詞'),
				_Utils_Tuple2('x3', '對象'),
				_Utils_Tuple2('x4', '語氣／媒介')
			]),
		c: _List_Nil,
		d: '交談／說話'
	},
		{
		b: 'dialogue',
		aB: 'cusku',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '表達者'),
				_Utils_Tuple2('x2', '引語'),
				_Utils_Tuple2('x3', '聽者'),
				_Utils_Tuple2('x4', '媒介')
			]),
		c: _List_Nil,
		d: '宣告／表達台詞'
	},
		{
		b: 'perception',
		aB: 'tirna',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '聽者'),
				_Utils_Tuple2('x2', '聲音／通話'),
				_Utils_Tuple2('x3', '聲源')
			]),
		c: _List_Nil,
		d: '聽見／接聽'
	},
		{
		b: 'perception',
		aB: 'ganse',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '感受者'),
				_Utils_Tuple2('x2', '刺激來源')
			]),
		c: _List_Nil,
		d: '感應／起雞皮疙瘩'
	},
		{
		b: 'event',
		aB: 'spofu',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '受損或掉落物'),
				_Utils_Tuple2('x2', '原因／施力者')
			]),
		c: _List_Nil,
		d: '滑落／碎裂'
	},
		{
		b: 'weather',
		aB: 'carvi',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '降雨區域'),
				_Utils_Tuple2('x2', '雨勢／形態')
			]),
		c: _List_Nil,
		d: '下雨／降雨'
	},
		{
		b: 'lighting',
		aB: 'gusni',
		_: _List_fromArray(
			[
				_Utils_Tuple2('x1', '光源'),
				_Utils_Tuple2('x2', '被照亮區域')
			]),
		c: _List_Nil,
		d: '照亮／光線變化'
	}
	]);
var $author$project$Lexicon$entryFor = function (selbri) {
	return $elm$core$List$head(
		A2(
			$elm$core$List$filter,
			function (e) {
				return _Utils_eq(e.aB, selbri);
			},
			$author$project$Lexicon$entries));
};
var $author$project$Lexicon$isKnown = function (selbri) {
	var _v0 = $author$project$Lexicon$entryFor(selbri);
	if (!_v0.$) {
		return true;
	} else {
		return false;
	}
};
var $elm$core$List$sort = function (xs) {
	return A2($elm$core$List$sortBy, $elm$core$Basics$identity, xs);
};
var $elm$virtual_dom$VirtualDom$attribute = F2(
	function (key, value) {
		return A2(
			_VirtualDom_attribute,
			_VirtualDom_noOnOrFormAction(key),
			_VirtualDom_noJavaScriptOrHtmlUri(value));
	});
var $elm$html$Html$Attributes$attribute = $elm$virtual_dom$VirtualDom$attribute;
var $author$project$Lexicon$categoryLabel = function (cat) {
	switch (cat) {
		case 'motion':
			return '移動與位置';
		case 'spatial':
			return '空間關係';
		case 'posture':
			return '姿態與身體動作';
		case 'gaze':
			return '注視';
		case 'perception':
			return '感知';
		case 'manipulation':
			return '物件操作';
		case 'interaction':
			return '人際互動';
		case 'wardrobe':
			return '服裝';
		case 'action':
			return '日常動作';
		case 'state':
			return '狀態';
		case 'dialogue':
			return '對話';
		case 'event':
			return '事件';
		case 'weather':
			return '天氣';
		case 'lighting':
			return '光線';
		default:
			return cat;
	}
};
var $elm$html$Html$optgroup = _VirtualDom_node('optgroup');
var $author$project$Main$viewSelbriGroup = F2(
	function (currentSel, cat) {
		var items = A2(
			$elm$core$List$filter,
			function (e) {
				return _Utils_eq(e.b, cat);
			},
			$author$project$Lexicon$entries);
		return $elm$core$List$isEmpty(items) ? $elm$html$Html$text('') : A2(
			$elm$html$Html$optgroup,
			_List_fromArray(
				[
					A2(
					$elm$html$Html$Attributes$attribute,
					'label',
					$author$project$Lexicon$categoryLabel(cat))
				]),
			A2(
				$elm$core$List$map,
				function (e) {
					return A2(
						$elm$html$Html$option,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$value(e.aB),
								$elm$html$Html$Attributes$selected(
								_Utils_eq(e.aB, currentSel))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(e.aB + (' — ' + e.d))
							]));
				},
				items));
	});
var $author$project$Main$UpdateSlotKind = F4(
	function (a, b, c, d) {
		return {$: 35, a: a, b: b, c: c, d: d};
	});
var $author$project$Main$PickRefSlot = F4(
	function (a, b, c, d) {
		return {$: 37, a: a, b: b, c: c, d: d};
	});
var $author$project$Main$takeWhile = F2(
	function (pred, list) {
		if (!list.b) {
			return _List_Nil;
		} else {
			var x = list.a;
			var xs = list.b;
			return pred(x) ? A2(
				$elm$core$List$cons,
				x,
				A2($author$project$Main$takeWhile, pred, xs)) : _List_Nil;
		}
	});
var $author$project$Main$refSlotCandidates = F3(
	function (shot, currentBeat, currentActionIdx) {
		var isCurrent = function (b) {
			return _Utils_eq(b.bz, currentBeat.bz);
		};
		var fromBeat = F2(
			function (beat, maxCount) {
				return A2(
					$elm$core$List$concatMap,
					function (_v1) {
						var ai = _v1.a;
						var act = _v1.b;
						return A2(
							$elm$core$List$map,
							function (_v3) {
								var sName = _v3.a;
								var sv = _v3.b;
								return {ag: ai, aj: beat.bz, ap: sName, aD: sv};
							},
							A2(
								$elm$core$List$filter,
								function (_v2) {
									var sv = _v2.b;
									return sv.al !== 'empty';
								},
								$elm$core$Dict$toList(act._)));
					},
					A2(
						$elm$core$List$filter,
						function (_v0) {
							var ai = _v0.a;
							return _Utils_cmp(ai, maxCount) < 0;
						},
						A2($elm$core$List$indexedMap, $elm$core$Tuple$pair, beat.ah)));
			});
		var before = A2(
			$author$project$Main$takeWhile,
			A2($elm$core$Basics$composeL, $elm$core$Basics$not, isCurrent),
			shot.ar);
		return $elm$core$List$reverse(
			_Utils_ap(
				A2(
					$elm$core$List$concatMap,
					function (b) {
						return A2(
							fromBeat,
							b,
							$elm$core$List$length(b.ah));
					},
					before),
				A2(fromBeat, currentBeat, currentActionIdx)));
	});
var $author$project$Types$slotSummary = F2(
	function (subjectTags, sv) {
		var _v0 = sv.al;
		switch (_v0) {
			case 'ref':
				var _v1 = A2($elm$core$Dict$get, sv.P, subjectTags);
				if (!_v1.$) {
					var tag = _v1.a;
					return tag + (' ' + sv.P);
				} else {
					return sv.P;
				}
			case 'ref_slot':
				return 'ri ← ' + (sv.bH + (':' + ($elm$core$String$fromInt(sv.bv) + (':' + sv.bm))));
			case 'quote':
				return '\"' + (sv.ab + '\"');
			case 'attr':
				return sv.au;
			case 'entity':
				return $elm$core$String$isEmpty(sv.au) ? sv.V : ($elm$core$List$isEmpty(sv.aK) ? sv.au : (sv.au + (' (' + (A2($elm$core$String$join, ', ', sv.aK) + ')'))));
			default:
				return '';
		}
	});
var $author$project$Main$viewRefSlotSelect = F6(
	function (shot, subjectTags, beat, actIdx, slotName, val) {
		var currentKey = $elm$core$String$isEmpty(val.bH) ? '' : (val.bH + ('|' + ($elm$core$String$fromInt(val.bv) + ('|' + val.bm))));
		var candidates = A3($author$project$Main$refSlotCandidates, shot, beat, actIdx);
		var opts = A2(
			$elm$core$List$map,
			function (cand) {
				return _Utils_Tuple2(
					cand.aj + ('|' + ($elm$core$String$fromInt(cand.ag) + ('|' + cand.ap))),
					'沿用 ' + (cand.aj + ('・動作' + ($elm$core$String$fromInt(cand.ag + 1) + ('・' + (cand.ap + ('（' + (A2($author$project$Types$slotSummary, subjectTags, cand.aD) + '）'))))))));
			},
			candidates);
		var optsWithCurrent = ((!$elm$core$String$isEmpty(currentKey)) && (!A2(
			$elm$core$List$any,
			function (_v0) {
				var k = _v0.a;
				return _Utils_eq(k, currentKey);
			},
			opts))) ? _Utils_ap(
			opts,
			_List_fromArray(
				[
					_Utils_Tuple2(currentKey, '目前引用：' + currentKey)
				])) : opts;
		return A4(
			$author$project$Main$selectBox,
			'select-sm grow',
			currentKey,
			A2(
				$elm$core$List$cons,
				_Utils_Tuple2('', '（選擇前一步的槽位）'),
				optsWithCurrent),
			A3($author$project$Main$PickRefSlot, beat.bz, actIdx, slotName));
	});
var $author$project$Main$viewSlotEditor = function (model) {
	return function (shot) {
		return function (compiled) {
			return function (mounted) {
				return function (subjectTags) {
					return function (beat) {
						return function (actIdx) {
							return function (act) {
								return function (slotName) {
									return function (slotLabel) {
										var current = A2($elm$core$Dict$get, slotName, act._);
										var kind = A2(
											$elm$core$Maybe$withDefault,
											'empty',
											A2(
												$elm$core$Maybe$map,
												function ($) {
													return $.al;
												},
												current));
										var val = A2($elm$core$Maybe$withDefault, $author$project$Types$emptySlot, current);
										return A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('slot-row')
												]),
											_List_fromArray(
												[
													A2(
													$elm$html$Html$div,
													_List_fromArray(
														[
															$elm$html$Html$Attributes$class('slot-label')
														]),
													_List_fromArray(
														[
															A2(
															$elm$html$Html$code,
															_List_Nil,
															_List_fromArray(
																[
																	$elm$html$Html$text(slotName)
																])),
															A2(
															$elm$html$Html$span,
															_List_Nil,
															_List_fromArray(
																[
																	$elm$html$Html$text(' ' + slotLabel)
																]))
														])),
													A2(
													$elm$html$Html$div,
													_List_fromArray(
														[
															$elm$html$Html$Attributes$class('slot-controls')
														]),
													_List_fromArray(
														[
															A2(
															$elm$html$Html$select,
															_List_fromArray(
																[
																	$elm$html$Html$Attributes$class('select select-sm slot-kind'),
																	$elm$html$Html$Attributes$value(kind),
																	$author$project$Main$onSelect(
																	A3($author$project$Main$UpdateSlotKind, beat.bz, actIdx, slotName))
																]),
															_List_fromArray(
																[
																	A2(
																	$elm$html$Html$option,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$value('empty'),
																			$elm$html$Html$Attributes$selected(kind === 'empty')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('（空槽位，自動省略）')
																		])),
																	A2(
																	$elm$html$Html$option,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$value('ref'),
																			$elm$html$Html$Attributes$selected(kind === 'ref')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('引用資產 ref')
																		])),
																	A2(
																	$elm$html$Html$option,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$value('ref_slot'),
																			$elm$html$Html$Attributes$selected(kind === 'ref_slot')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('沿用前一步 ref_slot（ri）')
																		])),
																	A2(
																	$elm$html$Html$option,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$value('quote'),
																			$elm$html$Html$Attributes$selected(kind === 'quote')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('台詞 quote')
																		])),
																	A2(
																	$elm$html$Html$option,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$value('attr'),
																			$elm$html$Html$Attributes$selected(kind === 'attr')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('屬性 attr')
																		])),
																	A2(
																	$elm$html$Html$option,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$value('entity'),
																			$elm$html$Html$Attributes$selected(kind === 'entity')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('實體 entity')
																		]))
																])),
															function () {
															switch (kind) {
																case 'ref':
																	return A4(
																		$author$project$Main$selectBox,
																		'select-sm',
																		val.P,
																		A2(
																			$elm$core$List$cons,
																			_Utils_Tuple2('', '（選擇本鏡頭資產）'),
																			mounted),
																		A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'target'));
																case 'ref_slot':
																	return A6($author$project$Main$viewRefSlotSelect, shot, subjectTags, beat, actIdx, slotName, val);
																case 'quote':
																	return A2(
																		$elm$html$Html$div,
																		_List_fromArray(
																			[
																				$elm$html$Html$Attributes$class('inline-fields')
																			]),
																		_List_fromArray(
																			[
																				A2(
																				$elm$html$Html$input,
																				_List_fromArray(
																					[
																						$elm$html$Html$Attributes$class('input input-sm grow'),
																						$elm$html$Html$Attributes$placeholder('台詞內容'),
																						$elm$html$Html$Attributes$value(val.ab),
																						$elm$html$Html$Events$onInput(
																						A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'text'))
																					]),
																				_List_Nil),
																				A4(
																				$author$project$Main$selectBox,
																				'select-sm lang-select',
																				val.bM,
																				_List_fromArray(
																					[
																						_Utils_Tuple2('zh', 'zh 中文'),
																						_Utils_Tuple2('ja', 'ja 日文'),
																						_Utils_Tuple2('en', 'en 英文')
																					]),
																				A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'lang'))
																			]));
																case 'attr':
																	return A2(
																		$elm$html$Html$input,
																		_List_fromArray(
																			[
																				$elm$html$Html$Attributes$class('input input-sm'),
																				$elm$html$Html$Attributes$placeholder('英文屬性描述（如 calm, decisive tone）'),
																				$elm$html$Html$Attributes$value(val.au),
																				$elm$html$Html$Events$onInput(
																				A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'en'))
																			]),
																		_List_Nil);
																case 'entity':
																	return A2(
																		$elm$html$Html$div,
																		_List_fromArray(
																			[
																				$elm$html$Html$Attributes$class('entity-fields')
																			]),
																		_List_fromArray(
																			[
																				A2(
																				$elm$html$Html$input,
																				_List_fromArray(
																					[
																						$elm$html$Html$Attributes$class('input input-sm'),
																						$elm$html$Html$Attributes$placeholder('英文實體描述 en（如 dark grey suit jacket）'),
																						$elm$html$Html$Attributes$value(val.au),
																						$elm$html$Html$Events$onInput(
																						A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'en'))
																					]),
																				_List_Nil),
																				A2(
																				$elm$html$Html$input,
																				_List_fromArray(
																					[
																						$elm$html$Html$Attributes$class('input input-sm mono'),
																						$elm$html$Html$Attributes$placeholder('Lojban（可選）'),
																						$elm$html$Html$Attributes$value(val.V),
																						$elm$html$Html$Events$onInput(
																						A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'lojban'))
																					]),
																				_List_Nil),
																				A2(
																				$elm$html$Html$input,
																				_List_fromArray(
																					[
																						$elm$html$Html$Attributes$class('input input-sm'),
																						$elm$html$Html$Attributes$placeholder('修飾詞 attrs（逗號分隔）'),
																						$elm$html$Html$Attributes$value(
																						A2($elm$core$String$join, ', ', val.aK)),
																						$elm$html$Html$Events$onInput(
																						A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, slotName, 'attrs'))
																					]),
																				_List_Nil)
																			]));
																default:
																	return A2(
																		$elm$html$Html$span,
																		_List_fromArray(
																			[
																				$elm$html$Html$Attributes$class('muted small')
																			]),
																		_List_fromArray(
																			[
																				$elm$html$Html$text('此槽位將自動省略')
																			]));
															}
														}()
														]))
												]));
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
var $author$project$Main$viewActionBlock = F8(
	function (model, shot, compiled, mounted, subjectTags, beat, actIdx, act) {
		var opVal = A2(
			$elm$core$Maybe$withDefault,
			'',
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.bW;
				},
				A2($elm$core$Dict$get, 'x2', act._)));
		var motionVal = A2(
			$elm$core$Maybe$withDefault,
			'',
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.bQ;
				},
				A2($elm$core$Dict$get, 'x3', act._)));
		var entry = $author$project$Lexicon$entryFor(act.aB);
		var slotLabels = function () {
			if (!entry.$) {
				var e = entry.a;
				return e._;
			} else {
				return _List_fromArray(
					[
						_Utils_Tuple2('x1', '槽位 x1'),
						_Utils_Tuple2('x2', '槽位 x2'),
						_Utils_Tuple2('x3', '槽位 x3'),
						_Utils_Tuple2('x4', '槽位 x4')
					]);
			}
		}();
		var labelKeys = A2($elm$core$List$map, $elm$core$Tuple$first, slotLabels);
		var extraKeys = $elm$core$List$sort(
			A2(
				$elm$core$List$filter,
				function (k) {
					return !A2($elm$core$List$member, k, labelKeys);
				},
				$elm$core$Dict$keys(act._)));
		var currentSel = $author$project$Lexicon$isKnown(act.aB) ? act.aB : '__custom__';
		var allSlots = _Utils_ap(
			slotLabels,
			A2(
				$elm$core$List$map,
				function (k) {
					return _Utils_Tuple2(k, '（多餘槽位）');
				},
				extraKeys));
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('action-block')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('action-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('action-index')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									'動作 ' + $elm$core$String$fromInt(actIdx + 1))
								])),
							A2(
							$elm$html$Html$select,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('select select-sm selbri-select'),
									$elm$html$Html$Attributes$value(currentSel),
									$author$project$Main$onSelect(
									A2($author$project$Main$UpdateActionSelbri, beat.bz, actIdx))
								]),
							_Utils_ap(
								A2(
									$elm$core$List$map,
									$author$project$Main$viewSelbriGroup(currentSel),
									$author$project$Lexicon$categoryOrder),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$option,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$value('__custom__'),
												$elm$html$Html$Attributes$selected(currentSel === '__custom__')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('自訂 selbri…')
											]))
									]))),
							A4(
							$author$project$Main$selectBox,
							'select-sm connector-select',
							act.aN,
							$author$project$Main$connectorOptions,
							A2($author$project$Main$UpdateActionConnector, beat.bz, actIdx)),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn'),
									$elm$html$Html$Attributes$title('刪除此動作'),
									$elm$html$Html$Events$onClick(
									A2($author$project$Main$DeleteAction, beat.bz, actIdx))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('×')
								]))
						])),
					(currentSel === '__custom__') ? A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('custom-selbri-row')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('mini-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('自訂 selbri')
								])),
							A2(
							$elm$html$Html$input,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('input input-sm mono'),
									$elm$html$Html$Attributes$placeholder('輸入 gismu 或自訂述詞（如 tavla）'),
									$elm$html$Html$Attributes$value(
									(act.aB === 'custom') ? '' : act.aB),
									$elm$html$Html$Events$onInput(
									A2($author$project$Main$UpdateActionSelbri, beat.bz, actIdx))
								]),
							_List_Nil)
						])) : $elm$html$Html$text(''),
					(act.aB === 'punji') ? A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('action-extra-row')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('mini-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('x3.motion')
								])),
							A4(
							$author$project$Main$selectBox,
							'select-sm',
							motionVal,
							_List_fromArray(
								[
									_Utils_Tuple2('', 'placing（一般放置）'),
									_Utils_Tuple2('slam', 'slamming（重放／摔）')
								]),
							A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, 'x3', 'motion'))
						])) : $elm$html$Html$text(''),
					(act.aB === 'kargau') ? A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('action-extra-row')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('mini-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('x2.op')
								])),
							A4(
							$author$project$Main$selectBox,
							'select-sm',
							opVal,
							_List_fromArray(
								[
									_Utils_Tuple2('', 'operating（一般操控）'),
									_Utils_Tuple2('open', 'pulling open（打開）'),
									_Utils_Tuple2('close', 'closing（關閉）')
								]),
							A4($author$project$Main$UpdateSlotField, beat.bz, actIdx, 'x2', 'op'))
						])) : $elm$html$Html$text(''),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('slot-list')
						]),
					A2(
						$elm$core$List$map,
						function (_v0) {
							var slotName = _v0.a;
							var slotLabel = _v0.b;
							return $author$project$Main$viewSlotEditor(model)(shot)(compiled)(mounted)(subjectTags)(beat)(actIdx)(act)(slotName)(slotLabel);
						},
						allSlots))
				]));
	});
var $author$project$Main$ToggleAudioBinding = F2(
	function (a, b) {
		return {$: 39, a: a, b: b};
	});
var $author$project$Main$UpdateAudioBinding = F3(
	function (a, b, c) {
		return {$: 40, a: a, b: b, c: c};
	});
var $author$project$Main$viewAudioBindingSection = F5(
	function (_v0, _v1, _v2, mounted, beat) {
		var subjectOpts = A2(
			$elm$core$List$filter,
			function (_v6) {
				var k = _v6.a;
				return !A2($elm$core$String$startsWith, 'audio_', k);
			},
			mounted);
		var quoteInfo = $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (sv) {
					return sv.al === 'quote';
				},
				A2(
					$elm$core$List$filterMap,
					function (a) {
						return A2($elm$core$Dict$get, 'x2', a._);
					},
					beat.ah)));
		var audioOpts = A2(
			$elm$core$List$filter,
			function (_v5) {
				var k = _v5.a;
				return A2($elm$core$String$startsWith, 'audio_', k);
			},
			mounted);
		var audioOptsFinal = $elm$core$List$isEmpty(audioOpts) ? mounted : audioOpts;
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('subsection')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('subsection-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('checkbox')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$input,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$type_('checkbox'),
											$elm$html$Html$Attributes$checked(
											!_Utils_eq(beat.bx, $elm$core$Maybe$Nothing)),
											$elm$html$Html$Events$onCheck(
											$author$project$Main$ToggleAudioBinding(beat.bz))
										]),
									_List_Nil),
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('Dialogue / audio_binding')
										]))
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('hint inline')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('自動包裝成 Dialogue: ... <d>[lang]...</d>')
								]))
						])),
					function () {
					var _v3 = beat.bx;
					if (!_v3.$) {
						var ab = _v3.a;
						return A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('audio-binding-box')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('form-grid two')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$label,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('field')
												]),
											_List_fromArray(
												[
													A2(
													$elm$html$Html$span,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text('speaker_ref（說話者）')
														])),
													A4(
													$author$project$Main$selectBox,
													'select-sm',
													ab.b0,
													subjectOpts,
													A2($author$project$Main$UpdateAudioBinding, beat.bz, 'speaker_ref'))
												])),
											A2(
											$elm$html$Html$label,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('field')
												]),
											_List_fromArray(
												[
													A2(
													$elm$html$Html$span,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text('voice_ref（聲線 <Audio>）')
														])),
													A4(
													$author$project$Main$selectBox,
													'select-sm',
													ab.b8,
													audioOptsFinal,
													A2($author$project$Main$UpdateAudioBinding, beat.bz, 'voice_ref'))
												]))
										])),
									function () {
									if (!quoteInfo.$) {
										var q = quoteInfo.a;
										return A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('quote-hint')
												]),
											_List_fromArray(
												[
													A2(
													$elm$html$Html$span,
													_List_fromArray(
														[
															$elm$html$Html$Attributes$class('tag soft')
														]),
													_List_fromArray(
														[
															$elm$html$Html$text('quote')
														])),
													$elm$html$Html$text(' 台詞：' + (q.ab + (' [' + (q.bM + ']'))))
												]));
									} else {
										return A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('quote-hint warn')
												]),
											_List_fromArray(
												[
													$elm$html$Html$text('提示：在任一動作的 x2 槽位選擇「台詞 quote」，才會填入 <d> 區塊內容。')
												]));
									}
								}()
								]));
					} else {
						return $elm$html$Html$text('');
					}
				}()
				]));
	});
var $author$project$Main$ToggleOnScreenText = F2(
	function (a, b) {
		return {$: 41, a: a, b: b};
	});
var $author$project$Main$UpdateOnScreenText = F3(
	function (a, b, c) {
		return {$: 42, a: a, b: b, c: c};
	});
var $author$project$Main$onScreenModes = _List_fromArray(
	[
		_Utils_Tuple2('visible on-screen text', 'visible on-screen text'),
		_Utils_Tuple2('stylized title card', 'stylized title card'),
		_Utils_Tuple2('lower-third caption', 'lower-third caption'),
		_Utils_Tuple2('neon sign text', 'neon sign text')
	]);
var $author$project$Main$withCurrent = F2(
	function (current, opts) {
		return ($elm$core$String$isEmpty(current) || A2(
			$elm$core$List$any,
			function (_v0) {
				var v = _v0.a;
				return _Utils_eq(v, current);
			},
			opts)) ? opts : A2(
			$elm$core$List$cons,
			_Utils_Tuple2(current, current),
			opts);
	});
var $author$project$Main$viewOnScreenSection = function (beat) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('subsection')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('subsection-head')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$label,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('checkbox')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$input,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$type_('checkbox'),
										$elm$html$Html$Attributes$checked(
										!_Utils_eq(beat.a4, $elm$core$Maybe$Nothing)),
										$elm$html$Html$Events$onCheck(
										$author$project$Main$ToggleOnScreenText(beat.bz))
									]),
								_List_Nil),
								A2(
								$elm$html$Html$span,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('畫面文字 on_screen_text')
									]))
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('hint inline')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('會把前綴 overlays. 自動改為 captions.')
							]))
					])),
				function () {
				var _v0 = beat.a4;
				if (!_v0.$) {
					var ost = _v0.a;
					return A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('form-grid two')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$label,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('field')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_Nil,
										_List_fromArray(
											[
												$elm$html$Html$text('text')
											])),
										A2(
										$elm$html$Html$input,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('input input-sm'),
												$elm$html$Html$Attributes$placeholder('畫面文字內容'),
												$elm$html$Html$Attributes$value(ost.ab),
												$elm$html$Html$Events$onInput(
												A2($author$project$Main$UpdateOnScreenText, beat.bz, 'text'))
											]),
										_List_Nil)
									])),
								A2(
								$elm$html$Html$label,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('field')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_Nil,
										_List_fromArray(
											[
												$elm$html$Html$text('render_mode')
											])),
										A4(
										$author$project$Main$selectBox,
										'select-sm',
										ost.bh,
										A2($author$project$Main$withCurrent, ost.bh, $author$project$Main$onScreenModes),
										A2($author$project$Main$UpdateOnScreenText, beat.bz, 'render_mode'))
									]))
							]));
				} else {
					return $elm$html$Html$text('');
				}
			}()
			]));
};
var $author$project$Main$AddStateEffect = function (a) {
	return {$: 43, a: a};
};
var $author$project$Main$DeleteStateEffect = F2(
	function (a, b) {
		return {$: 45, a: a, b: b};
	});
var $author$project$Main$UpdateStateEffect = F4(
	function (a, b, c, d) {
		return {$: 44, a: a, b: b, c: c, d: d};
	});
var $author$project$Main$viewStateEffectRow = F4(
	function (mounted, beatId, idx, eff) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('state-row effect-row')
				]),
			_List_fromArray(
				[
					A4(
					$author$project$Main$selectBox,
					'select-sm',
					eff.P,
					A2(
						$elm$core$List$cons,
						_Utils_Tuple2('', '（目標 refKey）'),
						mounted),
					A3($author$project$Main$UpdateStateEffect, beatId, idx, 'target')),
					A2(
					$elm$html$Html$input,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('input input-xs'),
							$elm$html$Html$Attributes$placeholder('field（如 wardrobe）'),
							$elm$html$Html$Attributes$value(eff.aT),
							$elm$html$Html$Events$onInput(
							A3($author$project$Main$UpdateStateEffect, beatId, idx, 'field'))
						]),
					_List_Nil),
					A2(
					$elm$html$Html$input,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('input input-xs'),
							$elm$html$Html$Attributes$placeholder('value（新狀態描述）'),
							$elm$html$Html$Attributes$value(eff.b6),
							$elm$html$Html$Events$onInput(
							A3($author$project$Main$UpdateStateEffect, beatId, idx, 'value'))
						]),
					_List_Nil),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('icon-btn'),
							$elm$html$Html$Attributes$title('刪除狀態變更'),
							$elm$html$Html$Events$onClick(
							A2($author$project$Main$DeleteStateEffect, beatId, idx))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('×')
						]))
				]));
	});
var $author$project$Main$viewStateEffectsSection = F5(
	function (_v0, _v1, mounted, _v2, beat) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('subsection')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('subsection-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$h4,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('狀態變更 state_effects')
								])),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('btn ghost small'),
									$elm$html$Html$Events$onClick(
									$author$project$Main$AddStateEffect(beat.bz))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('＋ 狀態變更')
								]))
						])),
					$elm$core$List$isEmpty(beat.b1) ? A2(
					$elm$html$Html$p,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('muted small')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('此 beat 結束後不更新狀態。')
						])) : A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('effects-list')
						]),
					A2(
						$elm$core$List$indexedMap,
						F2(
							function (i, eff) {
								return A4($author$project$Main$viewStateEffectRow, mounted, beat.bz, i, eff);
							}),
						beat.b1))
				]));
	});
var $author$project$Main$viewBeatCard = F7(
	function (model, shot, compiled, mounted, subjectTags, beatIndex, beat) {
		var lojbanLine = A2(
			$elm$core$Maybe$withDefault,
			'',
			$elm$core$List$head(
				A2($elm$core$List$drop, beatIndex, compiled.a_)));
		var locationVal = A2($elm$core$Maybe$withDefault, '', beat.bP);
		var locationOpts = A2(
			$elm$core$List$cons,
			_Utils_Tuple2('', '（無 location_ref）'),
			mounted);
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card beat-card')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('beat-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('beat-head-left')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('shot-badge')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											'[Shot ' + ($elm$core$String$fromInt(beatIndex + 1) + ']'))
										])),
									A2(
									$elm$html$Html$code,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('beat-id')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(beat.bz)
										])),
									A2(
									$elm$html$Html$input,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('input time-input'),
											$elm$html$Html$Attributes$placeholder('00:00-00:03'),
											$elm$html$Html$Attributes$value(beat.b4),
											$elm$html$Html$Events$onInput(
											$author$project$Main$UpdateBeatTime(beat.bz))
										]),
									_List_Nil)
								])),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn'),
									$elm$html$Html$Attributes$title('刪除此 beat'),
									$elm$html$Html$Events$onClick(
									$author$project$Main$DeleteBeat(beat.bz))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('×')
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('form-grid three')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('field')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('camera.framing')
										])),
									A4(
									$author$project$Main$selectBox,
									'',
									beat.as.bG,
									A2($author$project$Main$withCurrent, beat.as.bG, $author$project$Main$cameraFramingOptions),
									A2($author$project$Main$UpdateCamera, beat.bz, 'framing'))
								])),
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('field')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('camera.movement')
										])),
									A4(
									$author$project$Main$selectBox,
									'',
									beat.as.a0,
									A2($author$project$Main$withCurrent, beat.as.a0, $author$project$Main$cameraMovementOptions),
									A2($author$project$Main$UpdateCamera, beat.bz, 'movement'))
								])),
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('field')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('location_ref（vi <Subject>）')
										])),
									A4(
									$author$project$Main$selectBox,
									'',
									locationVal,
									locationOpts,
									A2(
										$elm$core$Basics$composeL,
										$author$project$Main$SetLocationRef(beat.bz),
										$author$project$Main$maybeFromString))
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('subsection')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('subsection-head')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$h4,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('動作鏈 actions')
										])),
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('btn ghost small'),
											$elm$html$Html$Events$onClick(
											$author$project$Main$AddAction(beat.bz))
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('＋ 動作')
										]))
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('actions-list')
								]),
							A2(
								$elm$core$List$indexedMap,
								F2(
									function (i, act) {
										return A8($author$project$Main$viewActionBlock, model, shot, compiled, mounted, subjectTags, beat, i, act);
									}),
								beat.ah)),
							$elm$core$List$isEmpty(beat.ah) ? A2(
							$elm$html$Html$p,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('muted small')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('尚未加入動作。點擊「＋ 動作」新增第一個 bridi。')
								])) : $elm$html$Html$text('')
						])),
					A5($author$project$Main$viewAudioBindingSection, model, shot, compiled, mounted, beat),
					$author$project$Main$viewOnScreenSection(beat),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('check-row')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('checkbox')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$input,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$type_('checkbox'),
											$elm$html$Html$Attributes$checked(beat.bO),
											$elm$html$Html$Events$onCheck(
											$author$project$Main$ToggleLipsClosed(beat.bz))
										]),
									_List_Nil),
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('lips_closed 閉嘴開關')
										]))
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('hint inline')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('旁白／電話音時附加 with closed, completely still lips and no jaw movement')
								]))
						])),
					A5($author$project$Main$viewStateEffectsSection, model, shot, mounted, subjectTags, beat),
					$elm$core$String$isEmpty(lojbanLine) ? $elm$html$Html$text('') : A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('lojban-foot')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('mini-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('Lojban')
								])),
							A2(
							$elm$html$Html$code,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(lojbanLine)
								]))
						]))
				]));
	});
var $author$project$Main$DeleteShot = function (a) {
	return {$: 4, a: a};
};
var $author$project$Main$UpdateAudioTrack = F2(
	function (a, b) {
		return {$: 25, a: a, b: b};
	});
var $author$project$Main$UpdateConstraint = F2(
	function (a, b) {
		return {$: 24, a: a, b: b};
	});
var $author$project$Main$UpdateShotDuration = function (a) {
	return {$: 23, a: a};
};
var $author$project$Main$UpdateShotId = function (a) {
	return {$: 22, a: a};
};
var $elm$html$Html$details = _VirtualDom_node('details');
var $elm$html$Html$Attributes$step = function (n) {
	return A2($elm$html$Html$Attributes$stringProperty, 'step', n);
};
var $elm$html$Html$summary = _VirtualDom_node('summary');
var $author$project$Main$viewShotMeta = F2(
	function (model, shot) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card shot-meta')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('card-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$h2,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('鏡頭設定')
								])),
							($elm$core$List$length(model.a.b_) > 1) ? A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('btn danger ghost small'),
									$elm$html$Html$Events$onClick(
									$author$project$Main$DeleteShot(shot.bl))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('刪除此鏡頭')
								])) : $elm$html$Html$text('')
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('form-grid two')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('field')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('shot_id')
										])),
									A2(
									$elm$html$Html$input,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('input'),
											$elm$html$Html$Attributes$value(shot.bl),
											$elm$html$Html$Events$onInput($author$project$Main$UpdateShotId)
										]),
									_List_Nil)
								])),
							A2(
							$elm$html$Html$label,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('field')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_Nil,
									_List_fromArray(
										[
											$elm$html$Html$text('duration_sec（秒）')
										])),
									A2(
									$elm$html$Html$input,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('input'),
											$elm$html$Html$Attributes$type_('number'),
											$elm$html$Html$Attributes$step('1'),
											$elm$html$Html$Attributes$value(
											$author$project$Main$formatNum(shot.bD)),
											$elm$html$Html$Events$onInput($author$project$Main$UpdateShotDuration)
										]),
									_List_Nil)
								]))
						])),
					A2(
					$elm$html$Html$details,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('fold')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$summary,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('全域約束 global_constraints')
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('form-grid')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('clean_frame_prefix')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$value(shot.aw.aM),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateConstraint('clean_frame_prefix'))
												]),
											_List_Nil)
										])),
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('style')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$value(shot.aw.b2),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateConstraint('style'))
												]),
											_List_Nil)
										])),
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('lighting')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$value(shot.aw.bN),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateConstraint('lighting'))
												]),
											_List_Nil)
										]))
								]))
						])),
					A2(
					$elm$html$Html$details,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('fold')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$summary,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('聲音軌 audio_track')
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('form-grid')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('soundscape')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$value(shot.by.b$),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateAudioTrack('soundscape'))
												]),
											_List_Nil)
										])),
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('accent_rule')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$value(shot.by.aI),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateAudioTrack('accent_rule'))
												]),
											_List_Nil)
										])),
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('music_prompt')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$value(shot.by.bS),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateAudioTrack('music_prompt'))
												]),
											_List_Nil)
										])),
									A2(
									$elm$html$Html$label,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('field')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text('music_duration（秒）')
												])),
											A2(
											$elm$html$Html$input,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('input'),
													$elm$html$Html$Attributes$type_('number'),
													$elm$html$Html$Attributes$step('1'),
													$elm$html$Html$Attributes$value(
													$author$project$Main$formatNum(shot.by.bR)),
													$elm$html$Html$Events$onInput(
													$author$project$Main$UpdateAudioTrack('music_duration'))
												]),
											_List_Nil)
										]))
								]))
						]))
				]));
	});
var $author$project$Main$viewCenter = F2(
	function (model, maybeShot) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('panel center-panel')
				]),
			function () {
				if (maybeShot.$ === 1) {
					return _List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('panel-body')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$p,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('empty-hint')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('沒有可編輯的鏡頭，請新增鏡頭或匯入專案。')
										]))
								]))
						]);
				} else {
					var shot = maybeShot.a;
					var compiled = A2($author$project$Compiler$compileShot, model.a.bY, shot);
					var mounted = A2(
						$elm$core$List$map,
						function (_v2) {
							var k = _v2.a;
							return _Utils_Tuple2(
								k,
								A2(
									$elm$core$Maybe$withDefault,
									k,
									A2(
										$elm$core$Maybe$map,
										function (i) {
											return i.I + (' ' + i.X.bT);
										},
										A2($elm$core$Dict$get, k, compiled.k))));
						},
						shot.be);
					var subjectTags = $elm$core$Dict$fromList(
						A2(
							$elm$core$List$map,
							function (_v1) {
								var k = _v1.a;
								return _Utils_Tuple2(
									k,
									A2(
										$elm$core$Maybe$withDefault,
										k,
										A2(
											$elm$core$Maybe$map,
											function ($) {
												return $.I;
											},
											A2($elm$core$Dict$get, k, compiled.k))));
							},
							shot.be));
					return _List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('panel-body')
								]),
							_List_fromArray(
								[
									A2($author$project$Main$viewShotMeta, model, shot),
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('beats-header')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$div,
											_List_Nil,
											_List_fromArray(
												[
													A2(
													$elm$html$Html$h2,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text('時間軸 beats')
														])),
													A2(
													$elm$html$Html$span,
													_List_fromArray(
														[
															$elm$html$Html$Attributes$class('muted small')
														]),
													_List_fromArray(
														[
															$elm$html$Html$text(
															$elm$core$String$fromInt(
																$elm$core$List$length(shot.ar)) + (' 個 beat・' + ($author$project$Main$formatNum(shot.bD) + ' 秒')))
														]))
												])),
											A2(
											$elm$html$Html$button,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('btn primary small'),
													$elm$html$Html$Events$onClick($author$project$Main$AddBeat)
												]),
											_List_fromArray(
												[
													$elm$html$Html$text('＋ 新增 beat')
												]))
										])),
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('beats')
										]),
									A2(
										$elm$core$List$indexedMap,
										F2(
											function (i, beat) {
												return A7($author$project$Main$viewBeatCard, model, shot, compiled, mounted, subjectTags, i, beat);
											}),
										shot.ar)),
									$elm$core$List$isEmpty(shot.ar) ? A2(
									$elm$html$Html$p,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('empty-hint')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('尚無 beat，點擊「新增 beat」開始建立分鏡。')
										])) : $elm$html$Html$text('')
								]))
						]);
				}
			}());
	});
var $author$project$Main$AddShot = {$: 3};
var $author$project$Main$CopyPrompt = {$: 7};
var $author$project$Main$ExportProject = {$: 12};
var $author$project$Main$OpenImport = {$: 14};
var $author$project$Main$SetTitle = function (a) {
	return {$: 1, a: a};
};
var $elm$html$Html$h1 = _VirtualDom_node('h1');
var $elm$html$Html$header = _VirtualDom_node('header');
var $author$project$Main$SelectShot = function (a) {
	return {$: 2, a: a};
};
var $author$project$Main$activeTab = F2(
	function (current, target) {
		return _Utils_eq(current, target) ? ' active' : '';
	});
var $author$project$Main$viewShotTab = F2(
	function (model, shot) {
		return A2(
			$elm$html$Html$button,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class(
					'shot-tab' + A2($author$project$Main$activeTab, model.h, shot.bl)),
					$elm$html$Html$Events$onClick(
					$author$project$Main$SelectShot(shot.bl)),
					$elm$html$Html$Attributes$title(shot.bl)
				]),
			_List_fromArray(
				[
					$elm$html$Html$text(shot.bl)
				]));
	});
var $author$project$Main$viewHeader = function (model) {
	return A2(
		$elm$html$Html$header,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('topbar')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('brand')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('brand-mark')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('L')
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('brand-text')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$h1,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('Lojban Prompt Studio')
									])),
								A2(
								$elm$html$Html$span,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('邏輯語分鏡 IR → 影片提示詞編譯器')
									]))
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('project-title-wrap')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('mini-label')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('專案')
							])),
						A2(
						$elm$html$Html$input,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('title-input'),
								$elm$html$Html$Attributes$value(model.a.ad),
								$elm$html$Html$Events$onInput($author$project$Main$SetTitle),
								$elm$html$Html$Attributes$placeholder('專案名稱')
							]),
						_List_Nil)
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('shot-tabs')
					]),
				_Utils_ap(
					A2(
						$elm$core$List$map,
						$author$project$Main$viewShotTab(model),
						model.a.b_),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('btn ghost small'),
									$elm$html$Html$Events$onClick($author$project$Main$AddShot)
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('＋ 新鏡頭')
								]))
						]))),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('top-actions')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$button,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('btn ghost small'),
								$elm$html$Html$Events$onClick($author$project$Main$OpenImport)
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('匯入 JSON')
							])),
						A2(
						$elm$html$Html$button,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('btn ghost small'),
								$elm$html$Html$Events$onClick($author$project$Main$ExportProject)
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								(model.e === 'export') ? '已匯出 ✓' : '匯出 JSON')
							])),
						A2(
						$elm$html$Html$button,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('btn primary small'),
								$elm$html$Html$Events$onClick($author$project$Main$CopyPrompt)
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								(model.e === 'prompt') ? '已複製 ✓' : '複製 Prompt')
							]))
					]))
			]));
};
var $author$project$Main$ApplyImport = {$: 17};
var $author$project$Main$CloseImport = {$: 15};
var $author$project$Main$ImportDraftChanged = function (a) {
	return {$: 16, a: a};
};
var $author$project$Main$LoadSample = {$: 21};
var $author$project$Main$PickFile = {$: 18};
var $elm$html$Html$h3 = _VirtualDom_node('h3');
var $elm$html$Html$textarea = _VirtualDom_node('textarea');
var $author$project$Main$viewImportModal = function (model) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('modal-overlay')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('modal')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('modal-head')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$h3,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('匯入專案 JSON')
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('icon-btn'),
										$elm$html$Html$Attributes$title('關閉'),
										$elm$html$Html$Events$onClick($author$project$Main$CloseImport)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('×')
									]))
							])),
						A2(
						$elm$html$Html$p,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('hint')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('貼上專案 JSON（包含 references 與 shots），或從檔案載入。套用後將取代目前專案並自動儲存。')
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('modal-actions-top')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn ghost small'),
										$elm$html$Html$Events$onClick($author$project$Main$PickFile)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('從檔案載入…')
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn ghost small'),
										$elm$html$Html$Events$onClick($author$project$Main$LoadSample)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('載入內建範例')
									]))
							])),
						A2(
						$elm$html$Html$textarea,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('json-input'),
								$elm$html$Html$Attributes$placeholder('{ \"title\": ... }'),
								$elm$html$Html$Events$onInput($author$project$Main$ImportDraftChanged)
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(model.C)
							])),
						$elm$core$String$isEmpty(model.q) ? $elm$html$Html$text('') : A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('error-box')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(model.q)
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
										$elm$html$Html$Attributes$class('btn ghost'),
										$elm$html$Html$Events$onClick($author$project$Main$CloseImport)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('取消')
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn primary'),
										$elm$html$Html$Events$onClick($author$project$Main$ApplyImport)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('套用匯入')
									]))
							]))
					]))
			]));
};
var $author$project$Main$SetLeftTab = function (a) {
	return {$: 5, a: a};
};
var $elm$html$Html$aside = _VirtualDom_node('aside');
var $author$project$Main$AddReference = {$: 52};
var $author$project$Main$SetMountPick = function (a) {
	return {$: 46, a: a};
};
var $author$project$Main$refTypeLabel = function (rt) {
	switch (rt) {
		case 'character':
			return '角色';
		case 'env':
			return '場景';
		case 'audio':
			return '音色';
		default:
			return rt;
	}
};
var $elm$html$Html$section = _VirtualDom_node('section');
var $author$project$Main$viewFinalStates = F2(
	function (subjectMap, finalStates) {
		var viewEntry = function (_v3) {
			var refKey = _v3.a;
			var fields = _v3.b;
			var tag = A2(
				$elm$core$Maybe$withDefault,
				refKey,
				A2(
					$elm$core$Maybe$map,
					function (i) {
						return i.I + (' ' + i.X.bT);
					},
					A2($elm$core$Dict$get, refKey, subjectMap)));
			var chips = A2(
				$elm$core$List$map,
				function (_v2) {
					var k = _v2.a;
					var v = _v2.b;
					return A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('state-chip')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('state-chip-key')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(k)
									])),
								$elm$html$Html$text(': ' + v)
							]));
				},
				A2(
					$elm$core$List$filter,
					function (_v1) {
						var v = _v1.b;
						return !$elm$core$String$isEmpty(v);
					},
					$elm$core$Dict$toList(fields)));
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('final-state-group')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('mini-label')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(tag)
							])),
						$elm$core$List$isEmpty(chips) ? A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('muted')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('（無狀態）')
							])) : A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('chips')
							]),
						chips)
					]));
		};
		var entries = A2(
			$elm$core$List$filter,
			function (_v0) {
				var k = _v0.a;
				return !A2($elm$core$String$startsWith, 'audio_', k);
			},
			$elm$core$Dict$toList(finalStates));
		return $elm$core$List$isEmpty(entries) ? A2(
			$elm$html$Html$p,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('muted small')
				]),
			_List_fromArray(
				[
					$elm$html$Html$text('尚無狀態資料。')
				])) : A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('final-states')
				]),
			A2($elm$core$List$map, viewEntry, entries));
	});
var $author$project$Main$AddInitialStateField = function (a) {
	return {$: 49, a: a};
};
var $author$project$Main$RemoveShotRef = function (a) {
	return {$: 48, a: a};
};
var $author$project$Main$DeleteInitialStateField = F2(
	function (a, b) {
		return {$: 51, a: a, b: b};
	});
var $author$project$Main$UpdateInitialStateField = F4(
	function (a, b, c, d) {
		return {$: 50, a: a, b: b, c: c, d: d};
	});
var $author$project$Main$viewInitialStateRow = F2(
	function (refKey, _v0) {
		var k = _v0.a;
		var val = _v0.b;
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('state-row')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$input,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('input input-xs key-input'),
							$elm$html$Html$Attributes$placeholder('欄位（如 wardrobe）'),
							$elm$html$Html$Attributes$value(k),
							$elm$html$Html$Events$onInput(
							A3($author$project$Main$UpdateInitialStateField, refKey, k, 'key'))
						]),
					_List_Nil),
					A2(
					$elm$html$Html$input,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('input input-xs'),
							$elm$html$Html$Attributes$placeholder('狀態值'),
							$elm$html$Html$Attributes$value(val),
							$elm$html$Html$Events$onInput(
							A3($author$project$Main$UpdateInitialStateField, refKey, k, 'value'))
						]),
					_List_Nil),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('icon-btn'),
							$elm$html$Html$Attributes$title('刪除狀態欄位'),
							$elm$html$Html$Events$onClick(
							A2($author$project$Main$DeleteInitialStateField, refKey, k))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('×')
						]))
				]));
	});
var $author$project$Main$viewMountedRef = F5(
	function (_v0, shot, compiled, _v1, _v2) {
		var refKey = _v2.a;
		var refId = _v2.b;
		var initStates = A2(
			$elm$core$Maybe$withDefault,
			$elm$core$Dict$empty,
			A2($elm$core$Dict$get, refKey, shot.bL));
		var info = A2($elm$core$Dict$get, refKey, compiled.k);
		var isAudio = A2(
			$elm$core$Maybe$withDefault,
			A2($elm$core$String$startsWith, 'audio_', refKey),
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.ak;
				},
				info));
		var mediaTag = A2(
			$elm$core$Maybe$withDefault,
			'',
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.W;
				},
				info));
		var meta = A2(
			$elm$core$Maybe$map,
			function ($) {
				return $.X;
			},
			info);
		var tag = A2(
			$elm$core$Maybe$withDefault,
			refKey,
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.I;
				},
				info));
		var tagClass = A2($elm$core$String$startsWith, '<Subject', tag) ? 'tag subject' : (A2($elm$core$String$startsWith, '<Picture', tag) ? 'tag picture' : 'tag audio');
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('asset-card')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('asset-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class(tagClass)
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(tag)
								])),
							A2(
							$elm$html$Html$code,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('refkey')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(refKey)
								])),
							($elm$core$String$isEmpty(mediaTag) || _Utils_eq(mediaTag, tag)) ? $elm$html$Html$text('') : A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('tag soft')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(mediaTag)
								])),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn'),
									$elm$html$Html$Attributes$title('從本鏡頭移除'),
									$elm$html$Html$Events$onClick(
									$author$project$Main$RemoveShotRef(refKey))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('×')
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('asset-name')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(
							A2(
								$elm$core$Maybe$withDefault,
								refId,
								A2(
									$elm$core$Maybe$map,
									function ($) {
										return $.bT;
									},
									meta)))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('asset-prompt')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(
							A2(
								$elm$core$Maybe$withDefault,
								'（找不到對應的 reference）',
								A2(
									$elm$core$Maybe$map,
									function ($) {
										return $.Y;
									},
									meta)))
						])),
					isAudio ? A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('asset-audio-note')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('音色參考：僅作為 <Audio N> 聲線綁定，不佔用 <Subject N> 編號。')
						])) : A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('state-editor')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('mini-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('初始狀態 initial_states')
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('state-rows')
								]),
							A2(
								$elm$core$List$map,
								$author$project$Main$viewInitialStateRow(refKey),
								$elm$core$Dict$toList(initStates))),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('btn ghost tiny'),
									$elm$html$Html$Events$onClick(
									$author$project$Main$AddInitialStateField(refKey))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('＋ 狀態欄位')
								]))
						]))
				]));
	});
var $author$project$Main$DeleteReference = function (a) {
	return {$: 54, a: a};
};
var $author$project$Main$UpdateReference = F3(
	function (a, b, c) {
		return {$: 53, a: a, b: b, c: c};
	});
var $author$project$Main$viewReferenceEditor = F3(
	function (_v0, idx, r) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('ref-editor')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('ref-editor-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$code,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('ref-id')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(r.aY)
								])),
							A2(
							$elm$html$Html$select,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('select select-sm'),
									$elm$html$Html$Attributes$value(r.bd),
									$author$project$Main$onSelect(
									A2($author$project$Main$UpdateReference, idx, 'ref_type'))
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$option,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$value('character'),
											$elm$html$Html$Attributes$selected(r.bd === 'character')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('character 角色')
										])),
									A2(
									$elm$html$Html$option,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$value('env'),
											$elm$html$Html$Attributes$selected(r.bd === 'env')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('env 場景')
										])),
									A2(
									$elm$html$Html$option,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$value('audio'),
											$elm$html$Html$Attributes$selected(r.bd === 'audio')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('audio 音色')
										]))
								])),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn'),
									$elm$html$Html$Attributes$title('刪除資產'),
									$elm$html$Html$Events$onClick(
									$author$project$Main$DeleteReference(idx))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('×')
								]))
						])),
					A2(
					$elm$html$Html$input,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('input input-sm'),
							$elm$html$Html$Attributes$placeholder('資產名稱'),
							$elm$html$Html$Attributes$value(r.bT),
							$elm$html$Html$Events$onInput(
							A2($author$project$Main$UpdateReference, idx, 'name'))
						]),
					_List_Nil),
					A2(
					$elm$html$Html$textarea,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('textarea textarea-sm'),
							$elm$html$Html$Attributes$placeholder('英文視覺描述 prompt（subject_definitions 會取冒號前第一段）'),
							$elm$html$Html$Events$onInput(
							A2($author$project$Main$UpdateReference, idx, 'prompt'))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(r.Y)
						]))
				]));
	});
var $author$project$Main$viewAssets = F2(
	function (model, shot) {
		var compiled = A2($author$project$Compiler$compileShot, model.a.bY, shot);
		var subjectTags = $elm$core$Dict$fromList(
			A2(
				$elm$core$List$map,
				function (i) {
					return _Utils_Tuple2(i.ao, i.I);
				},
				compiled.bf));
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('panel-body')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$section,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('side-section')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$h3,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('本鏡頭資產')
								])),
							A2(
							$elm$html$Html$p,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('hint')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('分鏡內以 refKey 引用；編譯器依掛載順序自動分配 <Subject N> / <Picture N> / <Audio N>。')
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('mounted-list')
								]),
							A2(
								$elm$core$List$map,
								A4($author$project$Main$viewMountedRef, model, shot, compiled, subjectTags),
								shot.be)),
							A2(
							$elm$html$Html$select,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('select'),
									$elm$html$Html$Attributes$value(model.D),
									$author$project$Main$onSelect($author$project$Main$SetMountPick)
								]),
							A2(
								$elm$core$List$cons,
								A2(
									$elm$html$Html$option,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$value(''),
											$elm$html$Html$Attributes$selected(model.D === '')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('＋ 掛載資產到本鏡頭…')
										])),
								A2(
									$elm$core$List$map,
									function (r) {
										return A2(
											$elm$html$Html$option,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$value(r.aY),
													$elm$html$Html$Attributes$selected(
													_Utils_eq(model.D, r.aY))
												]),
											_List_fromArray(
												[
													$elm$html$Html$text(
													$author$project$Main$refTypeLabel(r.bd) + ('・' + r.bT))
												]));
									},
									model.a.bY)))
						])),
					A2(
					$elm$html$Html$section,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('side-section')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$h3,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('狀態時間軸（最終狀態）')
								])),
							A2(
							$elm$html$Html$p,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('hint')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('initial_states 起始，依序套用各 beat 的 state_effects；下方為編譯後的 final_states。')
								])),
							A2($author$project$Main$viewFinalStates, compiled.k, compiled.aU)
						])),
					A2(
					$elm$html$Html$details,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('fold')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$summary,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(
									'全域參考庫 references（' + ($elm$core$String$fromInt(
										$elm$core$List$length(model.a.bY)) + '）'))
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('ref-list')
								]),
							A2(
								$elm$core$List$indexedMap,
								$author$project$Main$viewReferenceEditor(model),
								model.a.bY)),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('btn ghost small'),
									$elm$html$Html$Events$onClick($author$project$Main$AddReference)
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('＋ 新增資產')
								]))
						]))
				]));
	});
var $author$project$Main$viewLexEntry = function (e) {
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('lex-entry')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('lex-head')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$code,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('lex-selbri')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(e.aB)
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('lex-zh')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(e.d)
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('lex-slots')
					]),
				A2(
					$elm$core$List$map,
					function (_v0) {
						var k = _v0.a;
						var l = _v0.b;
						return A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('slot-chip')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(k + (' ' + l))
								]));
					},
					e._)),
				$elm$core$List$isEmpty(e.c) ? $elm$html$Html$text('') : A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('lex-hints')
					]),
				A2(
					$elm$core$List$map,
					function (h) {
						return A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('hint-chip')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('state: ' + h)
								]));
					},
					e.c))
			]));
};
var $author$project$Main$viewCategory = function (cat) {
	var items = A2(
		$elm$core$List$filter,
		function (e) {
			return _Utils_eq(e.b, cat);
		},
		$author$project$Lexicon$entries);
	return $elm$core$List$isEmpty(items) ? $elm$html$Html$text('') : A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('lex-cat')
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$h4,
				_List_Nil,
				_List_fromArray(
					[
						$elm$html$Html$text(
						$author$project$Lexicon$categoryLabel(cat))
					])),
				A2(
				$elm$html$Html$div,
				_List_Nil,
				A2($elm$core$List$map, $author$project$Main$viewLexEntry, items))
			]));
};
var $author$project$Main$viewLexicon = A2(
	$elm$html$Html$div,
	_List_fromArray(
		[
			$elm$html$Html$Attributes$class('panel-body')
		]),
	_List_fromArray(
		[
			A2(
			$elm$html$Html$p,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('hint')
				]),
			_List_fromArray(
				[
					$elm$html$Html$text('28 個高頻視覺 gismu。動作下拉選單依分類分組；槽位會自動依詞條切換，未收錄的動詞可用自訂 selbri。')
				])),
			A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('lex-list')
				]),
			A2($elm$core$List$map, $author$project$Main$viewCategory, $author$project$Lexicon$categoryOrder))
		]));
var $author$project$Main$viewLeft = F2(
	function (model, maybeShot) {
		return A2(
			$elm$html$Html$aside,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('panel left-panel')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel-tabs')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class(
									'tab' + A2($author$project$Main$activeTab, model.L, 'assets')),
									$elm$html$Html$Events$onClick(
									$author$project$Main$SetLeftTab('assets'))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('資產與狀態')
								])),
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class(
									'tab' + A2($author$project$Main$activeTab, model.L, 'lexicon')),
									$elm$html$Html$Events$onClick(
									$author$project$Main$SetLeftTab('lexicon'))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									'詞庫 ' + $elm$core$String$fromInt(
										$elm$core$List$length($author$project$Lexicon$entries)))
								]))
						])),
					function () {
					var _v0 = _Utils_Tuple2(model.L, maybeShot);
					if (_v0.a === 'lexicon') {
						return $author$project$Main$viewLexicon;
					} else {
						if (!_v0.b.$) {
							var shot = _v0.b.a;
							return A2($author$project$Main$viewAssets, model, shot);
						} else {
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('panel-body')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$p,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('empty-hint')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('尚無鏡頭。')
											]))
									]));
						}
					}
				}()
				]));
	});
var $author$project$Main$CopyAst = {$: 9};
var $elm$html$Html$pre = _VirtualDom_node('pre');
var $elm$html$Html$strong = _VirtualDom_node('strong');
var $author$project$Main$viewRightAst = F2(
	function (model, maybeShot) {
		if (maybeShot.$ === 1) {
			return A2(
				$elm$html$Html$p,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('empty-hint')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('尚無可匯出的 AST。')
					]));
		} else {
			var shot = maybeShot.a;
			return A2(
				$elm$html$Html$div,
				_List_Nil,
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('preview-head')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_Nil,
								_List_fromArray(
									[
										A2(
										$elm$html$Html$strong,
										_List_Nil,
										_List_fromArray(
											[
												$elm$html$Html$text('AST JSON')
											])),
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('muted')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('（當前鏡頭）')
											]))
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn primary small'),
										$elm$html$Html$Events$onClick($author$project$Main$CopyAst)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										(model.e === 'ast') ? '已複製 ✓' : '複製 AST')
									]))
							])),
						A2(
						$elm$html$Html$pre,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('json-block')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$code,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text(
										$author$project$JsonUtil$pretty(
											$author$project$Types$encodeShotJ(shot)))
									]))
							]))
					]));
		}
	});
var $author$project$Main$CopyBatch = {$: 10};
var $author$project$Main$DownloadBatch = {$: 13};
var $author$project$Main$CopyText = F2(
	function (a, b) {
		return {$: 11, a: a, b: b};
	});
var $author$project$Main$viewBatchCard = F2(
	function (idx, _v0) {
		var sid = _v0.a;
		var c = _v0.b;
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('batch-card')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('batch-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$strong,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(
									$elm$core$String$fromInt(idx + 1) + ('. ' + sid))
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('muted small')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									$author$project$Main$formatNum(c.aQ) + ('s · ' + ($elm$core$String$fromInt(
										$elm$core$String$length(c.Y)) + ' 字元')))
								]))
						])),
					A2(
					$elm$html$Html$pre,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('prompt-block small')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$code,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(c.Y)
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('btn-row')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('btn ghost tiny'),
									$elm$html$Html$Events$onClick(
									A2($author$project$Main$CopyText, c.Y, 'batch'))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('複製此鏡頭')
								]))
						]))
				]));
	});
var $author$project$Main$viewRightBatch = function (model) {
	var compiledShots = $author$project$Compiler$compileAll(model.a);
	return A2(
		$elm$html$Html$div,
		_List_Nil,
		_List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('preview-head')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_Nil,
						_List_fromArray(
							[
								A2(
								$elm$html$Html$strong,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('批次編譯')
									])),
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('muted')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										' · ' + ($elm$core$String$fromInt(
											$elm$core$List$length(compiledShots)) + ' 顆鏡頭'))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('btn-row')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn ghost small'),
										$elm$html$Html$Events$onClick($author$project$Main$CopyBatch)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										(model.e === 'batch') ? '已複製 ✓' : '複製全部')
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn primary small'),
										$elm$html$Html$Events$onClick($author$project$Main$DownloadBatch)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										(model.e === 'batchdl') ? '已下載 ✓' : '下載批次 JSON')
									]))
							]))
					])),
				$elm$core$List$isEmpty(compiledShots) ? A2(
				$elm$html$Html$p,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('empty-hint')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('專案中沒有鏡頭。')
					])) : A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('batch-list')
					]),
				A2($elm$core$List$indexedMap, $author$project$Main$viewBatchCard, compiledShots))
			]));
};
var $author$project$Main$CopyLojban = {$: 8};
var $author$project$Main$viewRightLojban = F2(
	function (model, maybeShot) {
		if (maybeShot.$ === 1) {
			return A2(
				$elm$html$Html$p,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('empty-hint')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('尚無可編譯的鏡頭。')
					]));
		} else {
			var shot = maybeShot.a;
			var compiled = A2($author$project$Compiler$compileShot, model.a.bY, shot);
			return A2(
				$elm$html$Html$div,
				_List_Nil,
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('preview-head')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_Nil,
								_List_fromArray(
									[
										A2(
										$elm$html$Html$strong,
										_List_Nil,
										_List_fromArray(
											[
												$elm$html$Html$text('Lojban 骨架')
											])),
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('muted')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('（供檢核結構與除錯）')
											]))
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn primary small'),
										$elm$html$Html$Events$onClick($author$project$Main$CopyLojban)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										(model.e === 'lojban') ? '已複製 ✓' : '複製 Lojban')
									]))
							])),
						A2(
						$elm$html$Html$pre,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('lojban-block')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$code,
								_List_Nil,
								A2(
									$elm$core$List$map,
									function (l) {
										return A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('lojban-line')
												]),
											_List_fromArray(
												[
													$elm$html$Html$text(l)
												]));
									},
									compiled.a_))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('info-card')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$span,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('mini-label')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('subject_definitions 骨架')
									])),
								A2(
								$elm$html$Html$pre,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('mini-pre')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$code,
										_List_Nil,
										_List_fromArray(
											[
												$elm$html$Html$text(compiled.bn)
											]))
									]))
							]))
					]));
		}
	});
var $author$project$Main$viewRightPrompt = F2(
	function (model, maybeShot) {
		if (maybeShot.$ === 1) {
			return A2(
				$elm$html$Html$p,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('empty-hint')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('尚無可編譯的鏡頭。')
					]));
		} else {
			var shot = maybeShot.a;
			var compiled = A2($author$project$Compiler$compileShot, model.a.bY, shot);
			return A2(
				$elm$html$Html$div,
				_List_Nil,
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('preview-head')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_Nil,
								_List_fromArray(
									[
										A2(
										$elm$html$Html$strong,
										_List_Nil,
										_List_fromArray(
											[
												$elm$html$Html$text(compiled.bk)
											])),
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('muted')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(
												' · ' + ($author$project$Main$formatNum(shot.bD) + ('s · ' + ($elm$core$String$fromInt(
													$elm$core$String$length(compiled.Y)) + ' 字元'))))
											]))
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn primary small'),
										$elm$html$Html$Events$onClick($author$project$Main$CopyPrompt)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										(model.e === 'prompt') ? '已複製 ✓' : '複製 Prompt')
									]))
							])),
						A2(
						$elm$html$Html$pre,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('prompt-block')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$code,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text(compiled.Y)
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('info-grid')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('info-card')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('mini-label')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('dialog')
											])),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('info-val')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(
												$elm$core$String$isEmpty(compiled.aP) ? '（無台詞）' : compiled.aP)
											]))
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('info-card')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('mini-label')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('ref_ids')
											])),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('info-val mono')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(
												A2($elm$core$String$join, ', ', compiled.bc))
											]))
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('info-card')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('mini-label')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('music_prompt')
											])),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('info-val')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(
												$elm$core$String$isEmpty(compiled.a2) ? '（無）' : (compiled.a2 + (' · ' + ($author$project$Main$formatNum(compiled.a1) + 's'))))
											]))
									]))
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('state-summary')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$h4,
								_List_Nil,
								_List_fromArray(
									[
										$elm$html$Html$text('最終狀態 final_states')
									])),
								A2($author$project$Main$viewFinalStates, compiled.k, compiled.aU)
							]))
					]));
		}
	});
var $author$project$Main$SetRightTab = function (a) {
	return {$: 6, a: a};
};
var $author$project$Main$viewRightTab = F3(
	function (model, tabId, labelText) {
		return A2(
			$elm$html$Html$button,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class(
					'tab' + A2($author$project$Main$activeTab, model.Z, tabId)),
					$elm$html$Html$Events$onClick(
					$author$project$Main$SetRightTab(tabId))
				]),
			_List_fromArray(
				[
					$elm$html$Html$text(labelText)
				]));
	});
var $author$project$Main$viewRight = F2(
	function (model, maybeShot) {
		return A2(
			$elm$html$Html$aside,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('panel right-panel')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel-tabs')
						]),
					_List_fromArray(
						[
							A3($author$project$Main$viewRightTab, model, 'prompt', '編譯 Prompt'),
							A3($author$project$Main$viewRightTab, model, 'lojban', 'Lojban 骨架'),
							A3($author$project$Main$viewRightTab, model, 'ast', 'AST JSON'),
							A3($author$project$Main$viewRightTab, model, 'batch', '批次編譯')
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel-body right-body')
						]),
					_List_fromArray(
						[
							function () {
							var _v0 = model.Z;
							switch (_v0) {
								case 'lojban':
									return A2($author$project$Main$viewRightLojban, model, maybeShot);
								case 'ast':
									return A2($author$project$Main$viewRightAst, model, maybeShot);
								case 'batch':
									return $author$project$Main$viewRightBatch(model);
								default:
									return A2($author$project$Main$viewRightPrompt, model, maybeShot);
							}
						}()
						]))
				]));
	});
var $author$project$Main$view = function (model) {
	var selectedShot = A2($author$project$Main$findShot, model.h, model.a.b_);
	return A2(
		$elm$html$Html$div,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('app')
			]),
		_List_fromArray(
			[
				$author$project$Main$viewHeader(model),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('workspace')
					]),
				_List_fromArray(
					[
						A2($author$project$Main$viewLeft, model, selectedShot),
						A2($author$project$Main$viewCenter, model, selectedShot),
						A2($author$project$Main$viewRight, model, selectedShot)
					])),
				model.z ? $author$project$Main$viewImportModal(model) : $elm$html$Html$text('')
			]));
};
var $author$project$Main$main = $elm$browser$Browser$element(
	{bK: $author$project$Main$init, b3: $author$project$Main$subscriptions, b5: $author$project$Main$update, b7: $author$project$Main$view});
_Platform_export({'Main':{'init':$author$project$Main$main(
	$elm$json$Json$Decode$succeed(0))(0)}});}(this));