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
	if (region.bC.aB === region.b3.aB)
	{
		return 'on line ' + region.bC.aB;
	}
	return 'on lines ' + region.bC.aB + ' through ' + region.b3.aB;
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
		impl.du,
		impl.dS,
		impl.dO,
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
		bF: record.bF,
		bu: record.bu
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
		var stopPropagation = tag == 1 ? value.b : tag == 3 && value.bF;
		var currentEventNode = (
			stopPropagation && event.stopPropagation(),
			(tag == 2 ? value.b : tag == 3 && value.bu) && event.preventDefault(),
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
		impl.du,
		impl.dS,
		impl.dO,
		function(sendToApp, initialModel) {
			var view = impl.dT;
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
		impl.du,
		impl.dS,
		impl.dO,
		function(sendToApp, initialModel) {
			var divertHrefToApp = impl.by && impl.by(sendToApp)
			var view = impl.dT;
			var title = _VirtualDom_doc.title;
			var bodyNode = _VirtualDom_doc.body;
			var currNode = _VirtualDom_virtualize(bodyNode);
			return _Browser_makeAnimator(initialModel, function(model)
			{
				_VirtualDom_divertHrefToApp = divertHrefToApp;
				var doc = view(model);
				var nextNode = _VirtualDom_node('body')(_List_Nil)(doc.bd);
				var patches = _VirtualDom_diff(currNode, nextNode);
				bodyNode = _VirtualDom_applyPatches(bodyNode, currNode, patches, sendToApp);
				currNode = nextNode;
				_VirtualDom_divertHrefToApp = 0;
				(title !== doc.bG) && (_VirtualDom_doc.title = title = doc.bG);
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
	var onUrlChange = impl.dC;
	var onUrlRequest = impl.dD;
	var key = function() { key.a(onUrlChange(_Browser_getUrl())); };

	return _Browser_document({
		by: function(sendToApp)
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
							&& curr.cz === next.cz
							&& curr.cc === next.cc
							&& curr.cu.a === next.cu.a
						)
							? $elm$browser$Browser$Internal(next)
							: $elm$browser$Browser$External(href)
					));
				}
			});
		},
		du: function(flags)
		{
			return A3(impl.du, flags, _Browser_getUrl(), key);
		},
		dT: impl.dT,
		dS: impl.dS,
		dO: impl.dO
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
		? { dp: 'hidden', c8: 'visibilitychange' }
		:
	(typeof _VirtualDom_doc.mozHidden !== 'undefined')
		? { dp: 'mozHidden', c8: 'mozvisibilitychange' }
		:
	(typeof _VirtualDom_doc.msHidden !== 'undefined')
		? { dp: 'msHidden', c8: 'msvisibilitychange' }
		:
	(typeof _VirtualDom_doc.webkitHidden !== 'undefined')
		? { dp: 'webkitHidden', c8: 'webkitvisibilitychange' }
		: { dp: 'hidden', c8: 'visibilitychange' };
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
		cJ: _Browser_getScene(),
		cZ: {
			c0: _Browser_window.pageXOffset,
			c1: _Browser_window.pageYOffset,
			c$: _Browser_doc.documentElement.clientWidth,
			ca: _Browser_doc.documentElement.clientHeight
		}
	};
}

function _Browser_getScene()
{
	var body = _Browser_doc.body;
	var elem = _Browser_doc.documentElement;
	return {
		c$: Math.max(body.scrollWidth, body.offsetWidth, elem.scrollWidth, elem.offsetWidth, elem.clientWidth),
		ca: Math.max(body.scrollHeight, body.offsetHeight, elem.scrollHeight, elem.offsetHeight, elem.clientHeight)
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
			cJ: {
				c$: node.scrollWidth,
				ca: node.scrollHeight
			},
			cZ: {
				c0: node.scrollLeft,
				c1: node.scrollTop,
				c$: node.clientWidth,
				ca: node.clientHeight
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
			cJ: _Browser_getScene(),
			cZ: {
				c0: x,
				c1: y,
				c$: _Browser_doc.documentElement.clientWidth,
				ca: _Browser_doc.documentElement.clientHeight
			},
			df: {
				c0: x + rect.left,
				c1: y + rect.top,
				c$: rect.width,
				ca: rect.height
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



function _Time_now(millisToPosix)
{
	return _Scheduler_binding(function(callback)
	{
		callback(_Scheduler_succeed(millisToPosix(Date.now())));
	});
}

var _Time_setInterval = F2(function(interval, task)
{
	return _Scheduler_binding(function(callback)
	{
		var id = setInterval(function() { _Scheduler_rawSpawn(task); }, interval);
		return function() { clearInterval(id); };
	});
});

function _Time_here()
{
	return _Scheduler_binding(function(callback)
	{
		callback(_Scheduler_succeed(
			A2($elm$time$Time$customZone, -(new Date().getTimezoneOffset()), _List_Nil)
		));
	});
}


function _Time_getZoneName()
{
	return _Scheduler_binding(function(callback)
	{
		try
		{
			var name = $elm$time$Time$Name(Intl.DateTimeFormat().resolvedOptions().timeZone);
		}
		catch (e)
		{
			var name = $elm$time$Time$Offset(new Date().getTimezoneOffset());
		}
		callback(_Scheduler_succeed(name));
	});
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
		return {b8: fragment, cc: host, cs: path, cu: port_, cz: protocol, cA: query};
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
var $author$project$Main$TitleMenu = 0;
var $author$project$Main$TitleScreen = 0;
var $author$project$Domain$ImageManifest$HeroineImage = F3(
	function (id, avatar, stand) {
		return {bM: avatar, c: id, cM: stand};
	});
var $elm$json$Json$Decode$field = _Json_decodeField;
var $elm$json$Json$Decode$at = F2(
	function (fields, decoder) {
		return A3($elm$core$List$foldr, $elm$json$Json$Decode$field, decoder, fields);
	});
var $elm$json$Json$Decode$map3 = _Json_map3;
var $elm$json$Json$Decode$string = _Json_decodeString;
var $author$project$Domain$ImageManifest$decodeHeroine = A4(
	$elm$json$Json$Decode$map3,
	$author$project$Domain$ImageManifest$HeroineImage,
	A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
	A2(
		$elm$json$Json$Decode$at,
		_List_fromArray(
			['avatar', 'path']),
		$elm$json$Json$Decode$string),
	A2(
		$elm$json$Json$Decode$at,
		_List_fromArray(
			['stand', 'path']),
		$elm$json$Json$Decode$string));
var $elm$core$Basics$composeR = F3(
	function (f, g, x) {
		return g(
			f(x));
	});
var $author$project$Domain$ImageManifest$PathEntry = F2(
	function (id, path) {
		return {c: id, cs: path};
	});
var $elm$json$Json$Decode$oneOf = _Json_oneOf;
var $elm$json$Json$Decode$maybe = function (decoder) {
	return $elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2($elm$json$Json$Decode$map, $elm$core$Maybe$Just, decoder),
				$elm$json$Json$Decode$succeed($elm$core$Maybe$Nothing)
			]));
};
var $author$project$Domain$ImageManifest$decodePathEntry = A3(
	$elm$json$Json$Decode$map2,
	$author$project$Domain$ImageManifest$PathEntry,
	A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'path', $elm$json$Json$Decode$string)));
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
var $elm$json$Json$Decode$list = _Json_decodeList;
var $author$project$Domain$ImageManifest$decodePathDict = function (field) {
	return A2(
		$elm$json$Json$Decode$map,
		A2(
			$elm$core$Basics$composeR,
			$elm$core$List$filterMap(
				function (s) {
					var _v0 = s.cs;
					if (!_v0.$) {
						var p = _v0.a;
						return $elm$core$Maybe$Just(
							_Utils_Tuple2(s.c, p));
					} else {
						return $elm$core$Maybe$Nothing;
					}
				}),
			$elm$core$Dict$fromList),
		A2(
			$elm$json$Json$Decode$field,
			field,
			$elm$json$Json$Decode$list($author$project$Domain$ImageManifest$decodePathEntry)));
};
var $elm$json$Json$Decode$map5 = _Json_map5;
var $elm$core$Maybe$withDefault = F2(
	function (_default, maybe) {
		if (!maybe.$) {
			var value = maybe.a;
			return value;
		} else {
			return _default;
		}
	});
var $author$project$Domain$ImageManifest$decode = A6(
	$elm$json$Json$Decode$map5,
	F5(
		function (heroines, scenes, events, items, textures) {
			return {
				aQ: $elm$core$Dict$fromList(
					A2(
						$elm$core$List$map,
						function (h) {
							return _Utils_Tuple2(h.c, h.bM);
						},
						heroines)),
				aj: events,
				aZ: items,
				a5: scenes,
				a7: $elm$core$Dict$fromList(
					A2(
						$elm$core$List$map,
						function (h) {
							return _Utils_Tuple2(h.c, h.cM);
						},
						heroines)),
				ba: textures
			};
		}),
	A2(
		$elm$json$Json$Decode$field,
		'heroines',
		$elm$json$Json$Decode$list($author$project$Domain$ImageManifest$decodeHeroine)),
	$author$project$Domain$ImageManifest$decodePathDict('scenes'),
	A2(
		$elm$json$Json$Decode$map,
		$elm$core$Maybe$withDefault($elm$core$Dict$empty),
		$elm$json$Json$Decode$maybe(
			$author$project$Domain$ImageManifest$decodePathDict('events'))),
	$author$project$Domain$ImageManifest$decodePathDict('items'),
	A2(
		$elm$json$Json$Decode$map,
		$elm$core$Maybe$withDefault($elm$core$Dict$empty),
		$elm$json$Json$Decode$maybe(
			$author$project$Domain$ImageManifest$decodePathDict('textures'))));
var $author$project$Domain$JsonCodec$GameData = function (clock) {
	return function (player) {
		return function (focus) {
			return function (heroines) {
				return function (intels) {
					return function (locations) {
						return function (events) {
							return function (itemNames) {
								return function (currentLocationId) {
									return function (rngSeed) {
										return {at: clock, b$: currentLocationId, aj: events, b7: focus, cb: heroines, cf: intels, ci: itemNames, dx: locations, dF: player, cH: rngSeed};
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
var $author$project$Domain$Types$GameClock = F6(
	function (day, maxDay, slot, isHoliday, weather, eveningRainChance) {
		return {ax: day, bi: eveningRainChance, bl: isHoliday, aC: maxDay, aH: slot, aN: weather};
	});
var $elm$json$Json$Decode$bool = _Json_decodeBool;
var $author$project$Domain$Types$Afternoon = 1;
var $author$project$Domain$Types$Evening = 2;
var $author$project$Domain$Types$Morning = 0;
var $author$project$Domain$Types$Night = 3;
var $elm$json$Json$Decode$andThen = _Json_andThen;
var $elm$json$Json$Decode$fail = _Json_fail;
var $author$project$Domain$JsonCodec$decodeTimeSlot = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'Morning':
				return $elm$json$Json$Decode$succeed(0);
			case 'Afternoon':
				return $elm$json$Json$Decode$succeed(1);
			case 'Evening':
				return $elm$json$Json$Decode$succeed(2);
			case 'Night':
				return $elm$json$Json$Decode$succeed(3);
			default:
				return $elm$json$Json$Decode$fail('Unknown TimeSlot: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$Types$Cloudy = 1;
var $author$project$Domain$Types$Rainy = 2;
var $author$project$Domain$Types$Sunny = 0;
var $author$project$Domain$JsonCodec$decodeWeather = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'Sunny':
				return $elm$json$Json$Decode$succeed(0);
			case 'Cloudy':
				return $elm$json$Json$Decode$succeed(1);
			case 'Rainy':
				return $elm$json$Json$Decode$succeed(2);
			default:
				return $elm$json$Json$Decode$fail('Unknown Weather: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $elm$json$Json$Decode$int = _Json_decodeInt;
var $elm$json$Json$Decode$map6 = _Json_map6;
var $author$project$Domain$JsonCodec$decodeClock = A7(
	$elm$json$Json$Decode$map6,
	$author$project$Domain$Types$GameClock,
	A2($elm$json$Json$Decode$field, 'day', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'maxDay', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'slot', $author$project$Domain$JsonCodec$decodeTimeSlot),
	A2($elm$json$Json$Decode$field, 'isHoliday', $elm$json$Json$Decode$bool),
	A2($elm$json$Json$Decode$field, 'weather', $author$project$Domain$JsonCodec$decodeWeather),
	A2($elm$json$Json$Decode$field, 'eveningRainChance', $elm$json$Json$Decode$int));
var $author$project$Domain$Types$FocusSystem = F2(
	function (maxSlots, slots) {
		return {bo: maxSlots, bA: slots};
	});
var $author$project$Domain$Types$FocusSlot = F3(
	function (slotIndex, heroineId, cooldownRemaining) {
		return {aT: cooldownRemaining, ak: heroineId, bz: slotIndex};
	});
var $author$project$Domain$JsonCodec$decodeFocusSlot = A4(
	$elm$json$Json$Decode$map3,
	$author$project$Domain$Types$FocusSlot,
	A2($elm$json$Json$Decode$field, 'slotIndex', $elm$json$Json$Decode$int),
	A2(
		$elm$json$Json$Decode$field,
		'heroineId',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'cooldownRemaining', $elm$json$Json$Decode$int));
var $author$project$Domain$JsonCodec$decodeFocus = A3(
	$elm$json$Json$Decode$map2,
	$author$project$Domain$Types$FocusSystem,
	A2($elm$json$Json$Decode$field, 'maxSlots', $elm$json$Json$Decode$int),
	A2(
		$elm$json$Json$Decode$field,
		'slots',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeFocusSlot)));
var $author$project$Domain$Types$ActiveGameEvent = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$PassiveGameEvent = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Types$EventBase = F9(
	function (id, heroineId, eventType, title, hintTitle, status, hideUntilFlagMet, scriptNodes, entryNodeId) {
		return {dh: entryNodeId, ay: eventType, ak: heroineId, dq: hideUntilFlagMet, dr: hintTitle, c: id, dM: scriptNodes, a8: status, bG: title};
	});
var $author$project$Domain$Types$BranchNode = function (a) {
	return {$: 2, a: a};
};
var $author$project$Domain$Types$ChoiceNode = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$LineNode = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Types$ChoiceOption = F4(
	function (label, condition, effects, targetNodeId) {
		return {aS: condition, de: effects, aA: label, dP: targetNodeId};
	});
var $author$project$Domain$Types$ChoiceCondition = F2(
	function (requiredItem, minStat) {
		return {cm: minStat, cE: requiredItem};
	});
var $author$project$Domain$Types$PlayerStats = F3(
	function (intelligence, physique, charm) {
		return {bf: charm, bk: intelligence, bt: physique};
	});
var $author$project$Domain$JsonCodec$decodeStats = A4(
	$elm$json$Json$Decode$map3,
	$author$project$Domain$Types$PlayerStats,
	A2($elm$json$Json$Decode$field, 'intelligence', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'physique', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'charm', $elm$json$Json$Decode$int));
var $author$project$Domain$JsonCodec$decodeChoiceCondition = A3(
	$elm$json$Json$Decode$map2,
	$author$project$Domain$Types$ChoiceCondition,
	A2(
		$elm$json$Json$Decode$field,
		'requiredItem',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'minStat',
		$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeStats)));
var $author$project$Domain$Types$NodeEffects = F7(
	function (trustDelta, staminaDelta, consumeItems, grantIntelIds, grantFlags, clearFlags, statRewards) {
		return {da: clearFlags, bZ: consumeItems, $7: grantFlags, bj: grantIntelIds, T: staminaDelta, bD: statRewards, cU: trustDelta};
	});
var $elm$json$Json$Decode$map7 = _Json_map7;
var $author$project$Domain$JsonCodec$decodeEffects = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Domain$Types$NodeEffects,
	A2($elm$json$Json$Decode$field, 'trustDelta', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'staminaDelta', $elm$json$Json$Decode$int),
	A2(
		$elm$json$Json$Decode$field,
		'consumeItems',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'grantIntelIds',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'grantFlags',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'clearFlags',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'statRewards', $author$project$Domain$JsonCodec$decodeStats));
var $elm$json$Json$Decode$map4 = _Json_map4;
var $author$project$Domain$JsonCodec$decodeChoiceOption = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Domain$Types$ChoiceOption,
	A2($elm$json$Json$Decode$field, 'label', $elm$json$Json$Decode$string),
	A2(
		$elm$json$Json$Decode$field,
		'condition',
		$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeChoiceCondition)),
	A2(
		$elm$json$Json$Decode$field,
		'effects',
		$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeEffects)),
	A2(
		$elm$json$Json$Decode$field,
		'targetNodeId',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$string)));
var $author$project$Domain$Types$HeroineSpeaker = function (a) {
	return {$: 3, a: a};
};
var $author$project$Domain$Types$InnerThought = {$: 2};
var $author$project$Domain$Types$Narrator = {$: 0};
var $author$project$Domain$Types$PlayerSpeaker = {$: 1};
var $author$project$Domain$JsonCodec$decodeSpeaker = A2(
	$elm$json$Json$Decode$andThen,
	function (tag) {
		switch (tag) {
			case 'Narrator':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Types$Narrator);
			case 'PlayerSpeaker':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Types$PlayerSpeaker);
			case 'InnerThought':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Types$InnerThought);
			case 'HeroineSpeaker':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Types$HeroineSpeaker,
					A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string));
			default:
				return $elm$json$Json$Decode$fail('Unknown Speaker: ' + tag);
		}
	},
	A2($elm$json$Json$Decode$field, 'tag', $elm$json$Json$Decode$string));
var $author$project$Domain$JsonCodec$decodeDialogueNode = A2(
	$elm$json$Json$Decode$andThen,
	function (tag) {
		switch (tag) {
			case 'LineNode':
				return A8(
					$elm$json$Json$Decode$map7,
					F7(
						function (id, speaker, expression, sfx, text, effects, nextNodeId) {
							return $author$project$Domain$Types$LineNode(
								{de: effects, u: expression, c: id, dB: nextNodeId, x: sfx, v: speaker, z: text});
						}),
					A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
					A2($elm$json$Json$Decode$field, 'speaker', $author$project$Domain$JsonCodec$decodeSpeaker),
					A2(
						$elm$json$Json$Decode$field,
						'expression',
						$elm$json$Json$Decode$maybe($elm$json$Json$Decode$string)),
					A2(
						$elm$json$Json$Decode$field,
						'sfx',
						$elm$json$Json$Decode$maybe($elm$json$Json$Decode$string)),
					A2($elm$json$Json$Decode$field, 'text', $elm$json$Json$Decode$string),
					A2(
						$elm$json$Json$Decode$field,
						'effects',
						$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeEffects)),
					A2(
						$elm$json$Json$Decode$field,
						'nextNodeId',
						$elm$json$Json$Decode$maybe($elm$json$Json$Decode$string)));
			case 'ChoiceNode':
				return A3(
					$elm$json$Json$Decode$map2,
					F2(
						function (id, choices) {
							return $author$project$Domain$Types$ChoiceNode(
								{c9: choices, c: id});
						}),
					A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
					A2(
						$elm$json$Json$Decode$field,
						'choices',
						$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeChoiceOption)));
			case 'BranchNode':
				return A6(
					$elm$json$Json$Decode$map5,
					F5(
						function (id, requiredFlags, minTrust, trueNodeId, falseNodeId) {
							return $author$project$Domain$Types$BranchNode(
								{dk: falseNodeId, c: id, dy: minTrust, cD: requiredFlags, dQ: trueNodeId});
						}),
					A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
					A2(
						$elm$json$Json$Decode$field,
						'requiredFlags',
						$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
					A2(
						$elm$json$Json$Decode$field,
						'minTrust',
						$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
					A2($elm$json$Json$Decode$field, 'trueNodeId', $elm$json$Json$Decode$string),
					A2($elm$json$Json$Decode$field, 'falseNodeId', $elm$json$Json$Decode$string));
			default:
				return $elm$json$Json$Decode$fail('Unknown DialogueNode: ' + tag);
		}
	},
	A2($elm$json$Json$Decode$field, 'tag', $elm$json$Json$Decode$string));
var $author$project$Domain$Types$Available = 1;
var $author$project$Domain$Types$Completed = 2;
var $author$project$Domain$Types$Expired = 3;
var $author$project$Domain$Types$Locked = 0;
var $author$project$Domain$Types$Revoked = 4;
var $author$project$Domain$JsonCodec$decodeEventStatus = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'Locked':
				return $elm$json$Json$Decode$succeed(0);
			case 'Available':
				return $elm$json$Json$Decode$succeed(1);
			case 'Completed':
				return $elm$json$Json$Decode$succeed(2);
			case 'Expired':
				return $elm$json$Json$Decode$succeed(3);
			case 'Revoked':
				return $elm$json$Json$Decode$succeed(4);
			default:
				return $elm$json$Json$Decode$fail('Unknown EventStatus: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$Types$Active = 1;
var $author$project$Domain$Types$Passive = 0;
var $author$project$Domain$JsonCodec$decodeEventType = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'Passive':
				return $elm$json$Json$Decode$succeed(0);
			case 'Active':
				return $elm$json$Json$Decode$succeed(1);
			default:
				return $elm$json$Json$Decode$fail('Unknown EventType: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$JsonCodec$andMap = F2(
	function (dec, funcDec) {
		return A3(
			$elm$json$Json$Decode$map2,
			F2(
				function (f, x) {
					return f(x);
				}),
			funcDec,
			dec);
	});
var $author$project$Domain$JsonCodec$map9 = function (f) {
	return function (da) {
		return function (db) {
			return function (dc) {
				return function (dd) {
					return function (de) {
						return function (df) {
							return function (dg) {
								return function (dh) {
									return function (di) {
										return A2(
											$author$project$Domain$JsonCodec$andMap,
											di,
											A2(
												$author$project$Domain$JsonCodec$andMap,
												dh,
												A2(
													$author$project$Domain$JsonCodec$andMap,
													dg,
													A2(
														$author$project$Domain$JsonCodec$andMap,
														df,
														A2(
															$author$project$Domain$JsonCodec$andMap,
															de,
															A2(
																$author$project$Domain$JsonCodec$andMap,
																dd,
																A2(
																	$author$project$Domain$JsonCodec$andMap,
																	dc,
																	A2(
																		$author$project$Domain$JsonCodec$andMap,
																		db,
																		A2(
																			$author$project$Domain$JsonCodec$andMap,
																			da,
																			$elm$json$Json$Decode$succeed(f))))))))));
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
var $author$project$Domain$JsonCodec$decodeEventBase = $author$project$Domain$JsonCodec$map9($author$project$Domain$Types$EventBase)(
	A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string))(
	A2($elm$json$Json$Decode$field, 'heroineId', $elm$json$Json$Decode$string))(
	A2($elm$json$Json$Decode$field, 'eventType', $author$project$Domain$JsonCodec$decodeEventType))(
	A2($elm$json$Json$Decode$field, 'title', $elm$json$Json$Decode$string))(
	A2($elm$json$Json$Decode$field, 'hintTitle', $elm$json$Json$Decode$string))(
	A2($elm$json$Json$Decode$field, 'status', $author$project$Domain$JsonCodec$decodeEventStatus))(
	A2($elm$json$Json$Decode$field, 'hideUntilFlagMet', $elm$json$Json$Decode$bool))(
	A2(
		$elm$json$Json$Decode$field,
		'scriptNodes',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeDialogueNode)))(
	A2($elm$json$Json$Decode$field, 'entryNodeId', $elm$json$Json$Decode$string));
var $author$project$Domain$Types$Prerequisites = F7(
	function (minTrust, requiredIntelIds, requiredStats, requiredItems, requiredFlags, eventIds, requiredActionCounts) {
		return {di: eventIds, dy: minTrust, dG: requiredActionCounts, cD: requiredFlags, dH: requiredIntelIds, dI: requiredItems, bw: requiredStats};
	});
var $author$project$Domain$Types$ActionCountRequirement = F3(
	function (locationId, actionId, minCount) {
		return {aq: actionId, dw: locationId, ck: minCount};
	});
var $author$project$Domain$JsonCodec$decodeActionCountRequirement = A4(
	$elm$json$Json$Decode$map3,
	$author$project$Domain$Types$ActionCountRequirement,
	A2($elm$json$Json$Decode$field, 'locationId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'actionId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'minCount', $elm$json$Json$Decode$int));
var $author$project$Domain$JsonCodec$decodePrerequisites = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Domain$Types$Prerequisites,
	A2(
		$elm$json$Json$Decode$field,
		'minTrust',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
	A2(
		$elm$json$Json$Decode$field,
		'requiredIntelIds',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'requiredStats', $author$project$Domain$JsonCodec$decodeStats),
	A2(
		$elm$json$Json$Decode$field,
		'requiredItems',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'requiredFlags',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'eventIds',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$map,
		$elm$core$Maybe$withDefault(_List_Nil),
		$elm$json$Json$Decode$maybe(
			A2(
				$elm$json$Json$Decode$field,
				'requiredActionCounts',
				$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeActionCountRequirement)))));
var $author$project$Domain$Types$TimeWindow = F4(
	function (minDay, maxDay, allowedSlots, allowedWeathers) {
		return {aO: allowedSlots, aP: allowedWeathers, aC: maxDay, cl: minDay};
	});
var $author$project$Domain$JsonCodec$decodeTimeWindow = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Domain$Types$TimeWindow,
	A2(
		$elm$json$Json$Decode$field,
		'minDay',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
	A2(
		$elm$json$Json$Decode$field,
		'maxDay',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
	A2(
		$elm$json$Json$Decode$field,
		'allowedSlots',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeTimeSlot)),
	A2(
		$elm$json$Json$Decode$field,
		'allowedWeathers',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeWeather)));
var $author$project$Domain$JsonCodec$decodeGameEvent = A2(
	$elm$json$Json$Decode$andThen,
	function (tag) {
		switch (tag) {
			case 'PassiveGameEvent':
				return A6(
					$elm$json$Json$Decode$map5,
					F5(
						function (base, locationId, timeWindow, prerequisites, revokesActiveEventIds) {
							return $author$project$Domain$Types$PassiveGameEvent(
								{bP: base, dw: locationId, a2: prerequisites, cG: revokesActiveEventIds, ad: timeWindow});
						}),
					A2($elm$json$Json$Decode$field, 'base', $author$project$Domain$JsonCodec$decodeEventBase),
					A2($elm$json$Json$Decode$field, 'locationId', $elm$json$Json$Decode$string),
					A2($elm$json$Json$Decode$field, 'timeWindow', $author$project$Domain$JsonCodec$decodeTimeWindow),
					A2($elm$json$Json$Decode$field, 'prerequisites', $author$project$Domain$JsonCodec$decodePrerequisites),
					A2(
						$elm$json$Json$Decode$field,
						'revokesActiveEventIds',
						$elm$json$Json$Decode$list($elm$json$Json$Decode$string)));
			case 'ActiveGameEvent':
				return A3(
					$elm$json$Json$Decode$map2,
					F2(
						function (base, prerequisites) {
							return $author$project$Domain$Types$ActiveGameEvent(
								{bP: base, a2: prerequisites});
						}),
					A2($elm$json$Json$Decode$field, 'base', $author$project$Domain$JsonCodec$decodeEventBase),
					A2($elm$json$Json$Decode$field, 'prerequisites', $author$project$Domain$JsonCodec$decodePrerequisites));
			default:
				return $elm$json$Json$Decode$fail('Unknown GameEvent: ' + tag);
		}
	},
	A2($elm$json$Json$Decode$field, 'tag', $elm$json$Json$Decode$string));
var $author$project$Domain$Types$Heroine = function (id) {
	return function (name) {
		return function (alias) {
			return function (nameIntelId) {
				return function (aliasIntelId) {
					return function (bio) {
						return function (trust) {
							return function (unlockedIntelIds) {
								return function (schedule) {
									return function (icebreakerEventId) {
										return function (finalRelationshipEventId) {
											return function (negativeFlagIds) {
												return {c5: alias, c6: aliasIntelId, bc: bio, dm: finalRelationshipEventId, ds: icebreakerEventId, c: id, co: name, dz: nameIntelId, dA: negativeFlagIds, dK: schedule, dR: trust, cX: unlockedIntelIds};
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
var $author$project$Domain$Types$ScheduleRule = F4(
	function (isHoliday, slot, allowedWeathers, locationId) {
		return {aP: allowedWeathers, bl: isHoliday, dw: locationId, aH: slot};
	});
var $author$project$Domain$JsonCodec$decodeScheduleRule = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Domain$Types$ScheduleRule,
	A2($elm$json$Json$Decode$field, 'isHoliday', $elm$json$Json$Decode$bool),
	A2($elm$json$Json$Decode$field, 'slot', $author$project$Domain$JsonCodec$decodeTimeSlot),
	A2(
		$elm$json$Json$Decode$field,
		'allowedWeathers',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeWeather)),
	A2($elm$json$Json$Decode$field, 'locationId', $elm$json$Json$Decode$string));
var $elm$core$Set$Set_elm_builtin = $elm$core$Basics$identity;
var $elm$core$Set$empty = $elm$core$Dict$empty;
var $elm$core$Set$insert = F2(
	function (key, _v0) {
		var dict = _v0;
		return A3($elm$core$Dict$insert, key, 0, dict);
	});
var $elm$core$Set$fromList = function (list) {
	return A3($elm$core$List$foldl, $elm$core$Set$insert, $elm$core$Set$empty, list);
};
var $author$project$Domain$JsonCodec$decodeHeroine = A2(
	$author$project$Domain$JsonCodec$andMap,
	A2(
		$elm$json$Json$Decode$field,
		'negativeFlagIds',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$author$project$Domain$JsonCodec$andMap,
		A2($elm$json$Json$Decode$field, 'finalRelationshipEventId', $elm$json$Json$Decode$string),
		A2(
			$author$project$Domain$JsonCodec$andMap,
			A2($elm$json$Json$Decode$field, 'icebreakerEventId', $elm$json$Json$Decode$string),
			A2(
				$author$project$Domain$JsonCodec$andMap,
				A2(
					$elm$json$Json$Decode$field,
					'schedule',
					$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeScheduleRule)),
				A2(
					$author$project$Domain$JsonCodec$andMap,
					A2(
						$elm$json$Json$Decode$field,
						'unlockedIntelIds',
						A2(
							$elm$json$Json$Decode$map,
							$elm$core$Set$fromList,
							$elm$json$Json$Decode$list($elm$json$Json$Decode$string))),
					A2(
						$author$project$Domain$JsonCodec$andMap,
						A2($elm$json$Json$Decode$field, 'trust', $elm$json$Json$Decode$int),
						A2(
							$author$project$Domain$JsonCodec$andMap,
							A2($elm$json$Json$Decode$field, 'bio', $elm$json$Json$Decode$string),
							A2(
								$author$project$Domain$JsonCodec$andMap,
								$elm$json$Json$Decode$maybe(
									A2($elm$json$Json$Decode$field, 'aliasIntelId', $elm$json$Json$Decode$string)),
								A2(
									$author$project$Domain$JsonCodec$andMap,
									$elm$json$Json$Decode$maybe(
										A2($elm$json$Json$Decode$field, 'nameIntelId', $elm$json$Json$Decode$string)),
									A2(
										$author$project$Domain$JsonCodec$andMap,
										A2(
											$elm$json$Json$Decode$map,
											$elm$core$Maybe$withDefault(''),
											$elm$json$Json$Decode$maybe(
												A2($elm$json$Json$Decode$field, 'alias', $elm$json$Json$Decode$string))),
										A2(
											$author$project$Domain$JsonCodec$andMap,
											A2($elm$json$Json$Decode$field, 'name', $elm$json$Json$Decode$string),
											A2(
												$author$project$Domain$JsonCodec$andMap,
												A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
												$elm$json$Json$Decode$succeed($author$project$Domain$Types$Heroine)))))))))))));
var $author$project$Domain$Types$Intel = F4(
	function (id, heroineId, category, summary) {
		return {as: category, ak: heroineId, c: id, a9: summary};
	});
var $author$project$Domain$Types$AliasIntel = 4;
var $author$project$Domain$Types$NameIntel = 3;
var $author$project$Domain$Types$PreferenceIntel = 1;
var $author$project$Domain$Types$ScheduleIntel = 0;
var $author$project$Domain$Types$SecretIntel = 2;
var $author$project$Domain$JsonCodec$decodeIntelCategory = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'ScheduleIntel':
				return $elm$json$Json$Decode$succeed(0);
			case 'PreferenceIntel':
				return $elm$json$Json$Decode$succeed(1);
			case 'SecretIntel':
				return $elm$json$Json$Decode$succeed(2);
			case 'NameIntel':
				return $elm$json$Json$Decode$succeed(3);
			case 'AliasIntel':
				return $elm$json$Json$Decode$succeed(4);
			default:
				return $elm$json$Json$Decode$fail('Unknown IntelCategory: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$JsonCodec$decodeIntel = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Domain$Types$Intel,
	A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'heroineId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'category', $author$project$Domain$JsonCodec$decodeIntelCategory),
	A2($elm$json$Json$Decode$field, 'summary', $elm$json$Json$Decode$string));
var $author$project$Domain$Types$Location = F4(
	function (id, name, availableActions, shopItems) {
		return {bL: availableActions, c: id, co: name, aG: shopItems};
	});
var $author$project$Domain$Types$MapAction = F7(
	function (id, label, costTimeSlots, staminaDelta, moneyDelta, statRewards, grantIntelIds) {
		return {bh: costTimeSlots, bj: grantIntelIds, c: id, aA: label, bq: moneyDelta, T: staminaDelta, bD: statRewards};
	});
var $author$project$Domain$JsonCodec$decodeMapAction = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Domain$Types$MapAction,
	A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'label', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'costTimeSlots', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'staminaDelta', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'moneyDelta', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'statRewards', $author$project$Domain$JsonCodec$decodeStats),
	A2(
		$elm$json$Json$Decode$field,
		'grantIntelIds',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)));
var $author$project$Domain$Types$ShopItem = F7(
	function (itemId, name, price, category, staminaRestore, dailyUseLimit, description) {
		return {as: category, aw: dailyUseLimit, m: description, Q: itemId, co: name, a4: price, cL: staminaRestore};
	});
var $author$project$Domain$Types$ApologyGift = 2;
var $author$project$Domain$Types$EfficiencyGear = 3;
var $author$project$Domain$Types$EventKey = 0;
var $author$project$Domain$Types$IntelGuide = 4;
var $author$project$Domain$Types$StaminaSupply = 1;
var $author$project$Domain$JsonCodec$decodeShopCategory = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'EventKey':
				return $elm$json$Json$Decode$succeed(0);
			case 'StaminaSupply':
				return $elm$json$Json$Decode$succeed(1);
			case 'ApologyGift':
				return $elm$json$Json$Decode$succeed(2);
			case 'EfficiencyGear':
				return $elm$json$Json$Decode$succeed(3);
			case 'IntelGuide':
				return $elm$json$Json$Decode$succeed(4);
			default:
				return $elm$json$Json$Decode$fail('Unknown ShopCategory: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$JsonCodec$decodeShopItem = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Domain$Types$ShopItem,
	A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'name', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'price', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'category', $author$project$Domain$JsonCodec$decodeShopCategory),
	A2(
		$elm$json$Json$Decode$field,
		'staminaRestore',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
	A2(
		$elm$json$Json$Decode$field,
		'dailyUseLimit',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
	A2($elm$json$Json$Decode$field, 'description', $elm$json$Json$Decode$string));
var $author$project$Domain$JsonCodec$decodeLocation = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Domain$Types$Location,
	A2($elm$json$Json$Decode$field, 'id', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'name', $elm$json$Json$Decode$string),
	A2(
		$elm$json$Json$Decode$field,
		'availableActions',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeMapAction)),
	A2(
		$elm$json$Json$Decode$field,
		'shopItems',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeShopItem)));
var $author$project$Domain$Types$Player = F6(
	function (stamina, maxStamina, money, stats, inventory, flags) {
		return {dn: flags, cg: inventory, aD: maxStamina, a1: money, an: stamina, ao: stats};
	});
var $elm$json$Json$Decode$keyValuePairs = _Json_decodeKeyValuePairs;
var $elm$json$Json$Decode$dict = function (decoder) {
	return A2(
		$elm$json$Json$Decode$map,
		$elm$core$Dict$fromList,
		$elm$json$Json$Decode$keyValuePairs(decoder));
};
var $author$project$Domain$JsonCodec$decodePlayer = A7(
	$elm$json$Json$Decode$map6,
	$author$project$Domain$Types$Player,
	A2($elm$json$Json$Decode$field, 'stamina', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'maxStamina', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'money', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'stats', $author$project$Domain$JsonCodec$decodeStats),
	A2(
		$elm$json$Json$Decode$field,
		'inventory',
		$elm$json$Json$Decode$dict($elm$json$Json$Decode$int)),
	A2(
		$elm$json$Json$Decode$field,
		'flags',
		A2(
			$elm$json$Json$Decode$map,
			$elm$core$Set$fromList,
			$elm$json$Json$Decode$list($elm$json$Json$Decode$string))));
var $author$project$Domain$JsonCodec$map10 = function (f) {
	return function (da) {
		return function (db) {
			return function (dc) {
				return function (dd) {
					return function (de) {
						return function (df) {
							return function (dg) {
								return function (dh) {
									return function (di) {
										return function (dj) {
											return A2(
												$author$project$Domain$JsonCodec$andMap,
												dj,
												A2(
													$author$project$Domain$JsonCodec$andMap,
													di,
													A2(
														$author$project$Domain$JsonCodec$andMap,
														dh,
														A2(
															$author$project$Domain$JsonCodec$andMap,
															dg,
															A2(
																$author$project$Domain$JsonCodec$andMap,
																df,
																A2(
																	$author$project$Domain$JsonCodec$andMap,
																	de,
																	A2(
																		$author$project$Domain$JsonCodec$andMap,
																		dd,
																		A2(
																			$author$project$Domain$JsonCodec$andMap,
																			dc,
																			A2(
																				$author$project$Domain$JsonCodec$andMap,
																				db,
																				A2(
																					$author$project$Domain$JsonCodec$andMap,
																					da,
																					$elm$json$Json$Decode$succeed(f)))))))))));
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
var $author$project$Domain$JsonCodec$decodeGameData = $author$project$Domain$JsonCodec$map10($author$project$Domain$JsonCodec$GameData)(
	A2($elm$json$Json$Decode$field, 'clock', $author$project$Domain$JsonCodec$decodeClock))(
	A2($elm$json$Json$Decode$field, 'player', $author$project$Domain$JsonCodec$decodePlayer))(
	A2($elm$json$Json$Decode$field, 'focus', $author$project$Domain$JsonCodec$decodeFocus))(
	A2(
		$elm$json$Json$Decode$field,
		'heroines',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeHeroine)))(
	A2(
		$elm$json$Json$Decode$field,
		'intels',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeIntel)))(
	A2(
		$elm$json$Json$Decode$field,
		'locations',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeLocation)))(
	A2(
		$elm$json$Json$Decode$field,
		'events',
		$elm$json$Json$Decode$list($author$project$Domain$JsonCodec$decodeGameEvent)))(
	A2(
		$elm$json$Json$Decode$field,
		'itemNames',
		$elm$json$Json$Decode$dict($elm$json$Json$Decode$string)))(
	A2($elm$json$Json$Decode$field, 'currentLocationId', $elm$json$Json$Decode$string))(
	A2($elm$json$Json$Decode$field, 'rngSeed', $elm$json$Json$Decode$int));
var $author$project$Domain$Data$decodeGameData = $author$project$Domain$JsonCodec$decodeGameData;
var $elm$json$Json$Decode$decodeValue = _Json_run;
var $author$project$Domain$ImageManifest$empty = {aQ: $elm$core$Dict$empty, aj: $elm$core$Dict$empty, aZ: $elm$core$Dict$empty, a5: $elm$core$Dict$empty, a7: $elm$core$Dict$empty, ba: $elm$core$Dict$empty};
var $author$project$Domain$Save$emptyStore = {aV: _List_Nil, a_: $elm$core$Maybe$Nothing};
var $elm$core$Platform$Cmd$batch = _Platform_batch;
var $elm$core$Platform$Cmd$none = $elm$core$Platform$Cmd$batch(_List_Nil);
var $author$project$Main$placeholderState = {
	c3: $elm$core$Dict$empty,
	c4: $elm$core$Maybe$Nothing,
	at: {ax: 1, bi: 0, bl: false, aC: 21, aH: 0, aN: 1},
	b$: '',
	b0: $elm$core$Dict$empty,
	dg: $elm$core$Maybe$Nothing,
	aj: $elm$core$Dict$empty,
	b7: {bo: 0, bA: _List_Nil},
	cb: $elm$core$Dict$empty,
	cf: $elm$core$Dict$empty,
	ci: $elm$core$Dict$empty,
	dv: $elm$core$Maybe$Nothing,
	dx: $elm$core$Dict$empty,
	dF: {
		dn: $elm$core$Set$empty,
		cg: $elm$core$Dict$empty,
		aD: 100,
		a1: 0,
		an: 0,
		ao: A3($author$project$Domain$Types$PlayerStats, 0, 0, 0)
	},
	cH: 0
};
var $elm$json$Json$Encode$string = _Json_wrap;
var $author$project$Main$setBgm = _Platform_outgoingPort('setBgm', $elm$json$Json$Encode$string);
var $elm$core$Result$withDefault = F2(
	function (def, result) {
		if (!result.$) {
			var a = result.a;
			return a;
		} else {
			return def;
		}
	});
var $author$project$Main$init = F3(
	function (flags, url, key) {
		var baseModel = {ag: $elm$core$Maybe$Nothing, av: '', az: $elm$core$Maybe$Nothing, n: $author$project$Domain$ImageManifest$empty, aY: false, bn: key, a$: $elm$core$Maybe$Nothing, e: $author$project$Main$NormalMode, al: false, k: $elm$core$Maybe$Nothing, F: $author$project$Domain$Save$emptyStore, S: 0, g: $elm$core$Maybe$Nothing, G: $elm$core$Maybe$Nothing, y: $elm$core$Maybe$Nothing, bE: $author$project$Main$placeholderState, l: 0, aJ: 'ev_lin_chat1', N: 0, A: $elm$core$Maybe$Nothing, d: $elm$core$Maybe$Nothing, bI: url};
		var _v0 = A2(
			$elm$json$Json$Decode$decodeValue,
			A2($elm$json$Json$Decode$field, 'gameData', $author$project$Domain$Data$decodeGameData),
			flags);
		if (!_v0.$) {
			var gameData = _v0.a;
			var images = A2(
				$elm$core$Result$withDefault,
				$author$project$Domain$ImageManifest$empty,
				A2(
					$elm$json$Json$Decode$decodeValue,
					A2($elm$json$Json$Decode$field, 'imageManifest', $author$project$Domain$ImageManifest$decode),
					flags));
			return _Utils_Tuple2(
				_Utils_update(
					baseModel,
					{
						av: 'bgm_romance',
						az: $elm$core$Maybe$Just(gameData),
						n: images
					}),
				$author$project$Main$setBgm('bgm_romance'));
		} else {
			var err = _v0.a;
			return _Utils_Tuple2(
				_Utils_update(
					baseModel,
					{
						a$: $elm$core$Maybe$Just(
							$elm$json$Json$Decode$errorToString(err))
					}),
				$elm$core$Platform$Cmd$none);
		}
	});
var $author$project$Stage$Player$FastTick = {$: 1};
var $author$project$Main$FullscreenChanged = function (a) {
	return {$: 20, a: a};
};
var $author$project$Main$SlotsLoaded = function (a) {
	return {$: 29, a: a};
};
var $author$project$Main$StageMsg = function (a) {
	return {$: 18, a: a};
};
var $author$project$Stage$Player$Tick = {$: 0};
var $elm$core$Platform$Sub$batch = _Platform_batch;
var $elm$time$Time$Every = F2(
	function (a, b) {
		return {$: 0, a: a, b: b};
	});
var $elm$time$Time$State = F2(
	function (taggers, processes) {
		return {cx: processes, cP: taggers};
	});
var $elm$time$Time$init = $elm$core$Task$succeed(
	A2($elm$time$Time$State, $elm$core$Dict$empty, $elm$core$Dict$empty));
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
var $elm$time$Time$addMySub = F2(
	function (_v0, state) {
		var interval = _v0.a;
		var tagger = _v0.b;
		var _v1 = A2($elm$core$Dict$get, interval, state);
		if (_v1.$ === 1) {
			return A3(
				$elm$core$Dict$insert,
				interval,
				_List_fromArray(
					[tagger]),
				state);
		} else {
			var taggers = _v1.a;
			return A3(
				$elm$core$Dict$insert,
				interval,
				A2($elm$core$List$cons, tagger, taggers),
				state);
		}
	});
var $elm$core$Process$kill = _Scheduler_kill;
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
var $elm$core$Dict$merge = F6(
	function (leftStep, bothStep, rightStep, leftDict, rightDict, initialResult) {
		var stepState = F3(
			function (rKey, rValue, _v0) {
				stepState:
				while (true) {
					var list = _v0.a;
					var result = _v0.b;
					if (!list.b) {
						return _Utils_Tuple2(
							list,
							A3(rightStep, rKey, rValue, result));
					} else {
						var _v2 = list.a;
						var lKey = _v2.a;
						var lValue = _v2.b;
						var rest = list.b;
						if (_Utils_cmp(lKey, rKey) < 0) {
							var $temp$rKey = rKey,
								$temp$rValue = rValue,
								$temp$_v0 = _Utils_Tuple2(
								rest,
								A3(leftStep, lKey, lValue, result));
							rKey = $temp$rKey;
							rValue = $temp$rValue;
							_v0 = $temp$_v0;
							continue stepState;
						} else {
							if (_Utils_cmp(lKey, rKey) > 0) {
								return _Utils_Tuple2(
									list,
									A3(rightStep, rKey, rValue, result));
							} else {
								return _Utils_Tuple2(
									rest,
									A4(bothStep, lKey, lValue, rValue, result));
							}
						}
					}
				}
			});
		var _v3 = A3(
			$elm$core$Dict$foldl,
			stepState,
			_Utils_Tuple2(
				$elm$core$Dict$toList(leftDict),
				initialResult),
			rightDict);
		var leftovers = _v3.a;
		var intermediateResult = _v3.b;
		return A3(
			$elm$core$List$foldl,
			F2(
				function (_v4, result) {
					var k = _v4.a;
					var v = _v4.b;
					return A3(leftStep, k, v, result);
				}),
			intermediateResult,
			leftovers);
	});
var $elm$core$Platform$sendToSelf = _Platform_sendToSelf;
var $elm$time$Time$Name = function (a) {
	return {$: 0, a: a};
};
var $elm$time$Time$Offset = function (a) {
	return {$: 1, a: a};
};
var $elm$time$Time$Zone = F2(
	function (a, b) {
		return {$: 0, a: a, b: b};
	});
var $elm$time$Time$customZone = $elm$time$Time$Zone;
var $elm$time$Time$setInterval = _Time_setInterval;
var $elm$core$Process$spawn = _Scheduler_spawn;
var $elm$time$Time$spawnHelp = F3(
	function (router, intervals, processes) {
		if (!intervals.b) {
			return $elm$core$Task$succeed(processes);
		} else {
			var interval = intervals.a;
			var rest = intervals.b;
			var spawnTimer = $elm$core$Process$spawn(
				A2(
					$elm$time$Time$setInterval,
					interval,
					A2($elm$core$Platform$sendToSelf, router, interval)));
			var spawnRest = function (id) {
				return A3(
					$elm$time$Time$spawnHelp,
					router,
					rest,
					A3($elm$core$Dict$insert, interval, id, processes));
			};
			return A2($elm$core$Task$andThen, spawnRest, spawnTimer);
		}
	});
var $elm$time$Time$onEffects = F3(
	function (router, subs, _v0) {
		var processes = _v0.cx;
		var rightStep = F3(
			function (_v6, id, _v7) {
				var spawns = _v7.a;
				var existing = _v7.b;
				var kills = _v7.c;
				return _Utils_Tuple3(
					spawns,
					existing,
					A2(
						$elm$core$Task$andThen,
						function (_v5) {
							return kills;
						},
						$elm$core$Process$kill(id)));
			});
		var newTaggers = A3($elm$core$List$foldl, $elm$time$Time$addMySub, $elm$core$Dict$empty, subs);
		var leftStep = F3(
			function (interval, taggers, _v4) {
				var spawns = _v4.a;
				var existing = _v4.b;
				var kills = _v4.c;
				return _Utils_Tuple3(
					A2($elm$core$List$cons, interval, spawns),
					existing,
					kills);
			});
		var bothStep = F4(
			function (interval, taggers, id, _v3) {
				var spawns = _v3.a;
				var existing = _v3.b;
				var kills = _v3.c;
				return _Utils_Tuple3(
					spawns,
					A3($elm$core$Dict$insert, interval, id, existing),
					kills);
			});
		var _v1 = A6(
			$elm$core$Dict$merge,
			leftStep,
			bothStep,
			rightStep,
			newTaggers,
			processes,
			_Utils_Tuple3(
				_List_Nil,
				$elm$core$Dict$empty,
				$elm$core$Task$succeed(0)));
		var spawnList = _v1.a;
		var existingDict = _v1.b;
		var killTask = _v1.c;
		return A2(
			$elm$core$Task$andThen,
			function (newProcesses) {
				return $elm$core$Task$succeed(
					A2($elm$time$Time$State, newTaggers, newProcesses));
			},
			A2(
				$elm$core$Task$andThen,
				function (_v2) {
					return A3($elm$time$Time$spawnHelp, router, spawnList, existingDict);
				},
				killTask));
	});
var $elm$time$Time$Posix = $elm$core$Basics$identity;
var $elm$time$Time$millisToPosix = $elm$core$Basics$identity;
var $elm$time$Time$now = _Time_now($elm$time$Time$millisToPosix);
var $elm$time$Time$onSelfMsg = F3(
	function (router, interval, state) {
		var _v0 = A2($elm$core$Dict$get, interval, state.cP);
		if (_v0.$ === 1) {
			return $elm$core$Task$succeed(state);
		} else {
			var taggers = _v0.a;
			var tellTaggers = function (time) {
				return $elm$core$Task$sequence(
					A2(
						$elm$core$List$map,
						function (tagger) {
							return A2(
								$elm$core$Platform$sendToApp,
								router,
								tagger(time));
						},
						taggers));
			};
			return A2(
				$elm$core$Task$andThen,
				function (_v1) {
					return $elm$core$Task$succeed(state);
				},
				A2($elm$core$Task$andThen, tellTaggers, $elm$time$Time$now));
		}
	});
var $elm$core$Basics$composeL = F3(
	function (g, f, x) {
		return g(
			f(x));
	});
var $elm$time$Time$subMap = F2(
	function (f, _v0) {
		var interval = _v0.a;
		var tagger = _v0.b;
		return A2(
			$elm$time$Time$Every,
			interval,
			A2($elm$core$Basics$composeL, f, tagger));
	});
_Platform_effectManagers['Time'] = _Platform_createManager($elm$time$Time$init, $elm$time$Time$onEffects, $elm$time$Time$onSelfMsg, 0, $elm$time$Time$subMap);
var $elm$time$Time$subscription = _Platform_leaf('Time');
var $elm$time$Time$every = F2(
	function (interval, tagger) {
		return $elm$time$Time$subscription(
			A2($elm$time$Time$Every, interval, tagger));
	});
var $author$project$Main$fullscreenChanged = _Platform_incomingPort('fullscreenChanged', $elm$json$Json$Decode$bool);
var $elm$core$Platform$Sub$none = $elm$core$Platform$Sub$batch(_List_Nil);
var $elm$browser$Browser$Events$Document = 0;
var $elm$browser$Browser$Events$MySub = F3(
	function (a, b, c) {
		return {$: 0, a: a, b: b, c: c};
	});
var $elm$browser$Browser$Events$State = F2(
	function (subs, pids) {
		return {ct: pids, cO: subs};
	});
var $elm$browser$Browser$Events$init = $elm$core$Task$succeed(
	A2($elm$browser$Browser$Events$State, _List_Nil, $elm$core$Dict$empty));
var $elm$browser$Browser$Events$nodeToKey = function (node) {
	if (!node) {
		return 'd_';
	} else {
		return 'w_';
	}
};
var $elm$browser$Browser$Events$addKey = function (sub) {
	var node = sub.a;
	var name = sub.b;
	return _Utils_Tuple2(
		_Utils_ap(
			$elm$browser$Browser$Events$nodeToKey(node),
			name),
		sub);
};
var $elm$browser$Browser$Events$Event = F2(
	function (key, event) {
		return {b4: event, bn: key};
	});
var $elm$browser$Browser$Events$spawn = F3(
	function (router, key, _v0) {
		var node = _v0.a;
		var name = _v0.b;
		var actualNode = function () {
			if (!node) {
				return _Browser_doc;
			} else {
				return _Browser_window;
			}
		}();
		return A2(
			$elm$core$Task$map,
			function (value) {
				return _Utils_Tuple2(key, value);
			},
			A3(
				_Browser_on,
				actualNode,
				name,
				function (event) {
					return A2(
						$elm$core$Platform$sendToSelf,
						router,
						A2($elm$browser$Browser$Events$Event, key, event));
				}));
	});
var $elm$core$Dict$union = F2(
	function (t1, t2) {
		return A3($elm$core$Dict$foldl, $elm$core$Dict$insert, t2, t1);
	});
var $elm$browser$Browser$Events$onEffects = F3(
	function (router, subs, state) {
		var stepRight = F3(
			function (key, sub, _v6) {
				var deads = _v6.a;
				var lives = _v6.b;
				var news = _v6.c;
				return _Utils_Tuple3(
					deads,
					lives,
					A2(
						$elm$core$List$cons,
						A3($elm$browser$Browser$Events$spawn, router, key, sub),
						news));
			});
		var stepLeft = F3(
			function (_v4, pid, _v5) {
				var deads = _v5.a;
				var lives = _v5.b;
				var news = _v5.c;
				return _Utils_Tuple3(
					A2($elm$core$List$cons, pid, deads),
					lives,
					news);
			});
		var stepBoth = F4(
			function (key, pid, _v2, _v3) {
				var deads = _v3.a;
				var lives = _v3.b;
				var news = _v3.c;
				return _Utils_Tuple3(
					deads,
					A3($elm$core$Dict$insert, key, pid, lives),
					news);
			});
		var newSubs = A2($elm$core$List$map, $elm$browser$Browser$Events$addKey, subs);
		var _v0 = A6(
			$elm$core$Dict$merge,
			stepLeft,
			stepBoth,
			stepRight,
			state.ct,
			$elm$core$Dict$fromList(newSubs),
			_Utils_Tuple3(_List_Nil, $elm$core$Dict$empty, _List_Nil));
		var deadPids = _v0.a;
		var livePids = _v0.b;
		var makeNewPids = _v0.c;
		return A2(
			$elm$core$Task$andThen,
			function (pids) {
				return $elm$core$Task$succeed(
					A2(
						$elm$browser$Browser$Events$State,
						newSubs,
						A2(
							$elm$core$Dict$union,
							livePids,
							$elm$core$Dict$fromList(pids))));
			},
			A2(
				$elm$core$Task$andThen,
				function (_v1) {
					return $elm$core$Task$sequence(makeNewPids);
				},
				$elm$core$Task$sequence(
					A2($elm$core$List$map, $elm$core$Process$kill, deadPids))));
	});
var $elm$browser$Browser$Events$onSelfMsg = F3(
	function (router, _v0, state) {
		var key = _v0.bn;
		var event = _v0.b4;
		var toMessage = function (_v2) {
			var subKey = _v2.a;
			var _v3 = _v2.b;
			var node = _v3.a;
			var name = _v3.b;
			var decoder = _v3.c;
			return _Utils_eq(subKey, key) ? A2(_Browser_decodeEvent, decoder, event) : $elm$core$Maybe$Nothing;
		};
		var messages = A2($elm$core$List$filterMap, toMessage, state.cO);
		return A2(
			$elm$core$Task$andThen,
			function (_v1) {
				return $elm$core$Task$succeed(state);
			},
			$elm$core$Task$sequence(
				A2(
					$elm$core$List$map,
					$elm$core$Platform$sendToApp(router),
					messages)));
	});
var $elm$browser$Browser$Events$subMap = F2(
	function (func, _v0) {
		var node = _v0.a;
		var name = _v0.b;
		var decoder = _v0.c;
		return A3(
			$elm$browser$Browser$Events$MySub,
			node,
			name,
			A2($elm$json$Json$Decode$map, func, decoder));
	});
_Platform_effectManagers['Browser.Events'] = _Platform_createManager($elm$browser$Browser$Events$init, $elm$browser$Browser$Events$onEffects, $elm$browser$Browser$Events$onSelfMsg, 0, $elm$browser$Browser$Events$subMap);
var $elm$browser$Browser$Events$subscription = _Platform_leaf('Browser.Events');
var $elm$browser$Browser$Events$on = F3(
	function (node, name, decoder) {
		return $elm$browser$Browser$Events$subscription(
			A3($elm$browser$Browser$Events$MySub, node, name, decoder));
	});
var $elm$browser$Browser$Events$onKeyDown = A2($elm$browser$Browser$Events$on, 0, 'keydown');
var $elm$browser$Browser$Events$onKeyUp = A2($elm$browser$Browser$Events$on, 0, 'keyup');
var $elm$json$Json$Decode$value = _Json_decodeValue;
var $author$project$Main$slotsLoaded = _Platform_incomingPort('slotsLoaded', $elm$json$Json$Decode$value);
var $author$project$Stage$Player$KeyDown = F2(
	function (a, b) {
		return {$: 2, a: a, b: b};
	});
var $author$project$Stage$Player$ArrowDownKey = 3;
var $author$project$Stage$Player$ArrowUpKey = 2;
var $author$project$Stage$Player$EnterKey = 1;
var $author$project$Stage$Player$OtherKey = 4;
var $author$project$Stage$Player$SpaceKey = 0;
var $author$project$Main$stageKeyOf = function (key) {
	switch (key) {
		case ' ':
			return 0;
		case 'Enter':
			return 1;
		case 'ArrowUp':
			return 2;
		case 'ArrowDown':
			return 3;
		default:
			return 4;
	}
};
var $author$project$Main$stageKeyDown = A3(
	$elm$json$Json$Decode$map2,
	F2(
		function (key, repeat) {
			return $author$project$Main$StageMsg(
				A2(
					$author$project$Stage$Player$KeyDown,
					$author$project$Main$stageKeyOf(key),
					repeat));
		}),
	A2($elm$json$Json$Decode$field, 'key', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2($elm$json$Json$Decode$field, 'repeat', $elm$json$Json$Decode$bool),
				$elm$json$Json$Decode$succeed(false)
			])));
var $author$project$Stage$Player$KeyUp = function (a) {
	return {$: 3, a: a};
};
var $author$project$Main$stageKeyUp = A2(
	$elm$json$Json$Decode$map,
	function (key) {
		return $author$project$Main$StageMsg(
			$author$project$Stage$Player$KeyUp(
				$author$project$Main$stageKeyOf(key)));
	},
	A2($elm$json$Json$Decode$field, 'key', $elm$json$Json$Decode$string));
var $author$project$Main$subscriptions = function (model) {
	var fsSub = $elm$core$Platform$Sub$batch(
		_List_fromArray(
			[
				$author$project$Main$fullscreenChanged($author$project$Main$FullscreenChanged),
				$author$project$Main$slotsLoaded($author$project$Main$SlotsLoaded)
			]));
	var _v0 = model.g;
	if (_v0.$ === 1) {
		return fsSub;
	} else {
		var session = _v0.a;
		return $elm$core$Platform$Sub$batch(
			_List_fromArray(
				[
					fsSub,
					$elm$browser$Browser$Events$onKeyDown($author$project$Main$stageKeyDown),
					$elm$browser$Browser$Events$onKeyUp($author$project$Main$stageKeyUp),
					A2(
					$elm$time$Time$every,
					30,
					function (_v1) {
						return $author$project$Main$StageMsg($author$project$Stage$Player$Tick);
					}),
					session.M.dl ? A2(
					$elm$time$Time$every,
					80,
					function (_v2) {
						return $author$project$Main$StageMsg($author$project$Stage$Player$FastTick);
					}) : $elm$core$Platform$Sub$none
				]));
	}
};
var $author$project$Main$GameScreen = 1;
var $elm$json$Json$Encode$dict = F3(
	function (toKey, toValue, dictionary) {
		return _Json_wrap(
			A3(
				$elm$core$Dict$foldl,
				F3(
					function (key, value, obj) {
						return A3(
							_Json_addField,
							toKey(key),
							toValue(value),
							obj);
					}),
				_Json_emptyObject(0),
				dictionary));
	});
var $elm$json$Json$Encode$int = _Json_wrap;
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
var $author$project$Domain$JsonCodec$encodeSettlement = function (s) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'eventTitle',
				$elm$json$Json$Encode$string(s.ai)),
				_Utils_Tuple2(
				'trustDelta',
				$elm$json$Json$Encode$int(s.cU)),
				_Utils_Tuple2(
				'staminaDelta',
				$elm$json$Json$Encode$int(s.T)),
				_Utils_Tuple2(
				'consumedItems',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, s.bg)),
				_Utils_Tuple2(
				'unlockedIntelSummaries',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, s.bH)),
				_Utils_Tuple2(
				'revokedEventTitles',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, s.bx))
			]));
};
var $author$project$Domain$JsonCodec$encodeActiveDialogue = function (a) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'eventId',
				$elm$json$Json$Encode$string(a.B)),
				_Utils_Tuple2(
				'currentNodeId',
				$elm$json$Json$Encode$string(a.dc)),
				_Utils_Tuple2(
				'settlementBuffer',
				$author$project$Domain$JsonCodec$encodeSettlement(a.a6))
			]));
};
var $elm$json$Json$Encode$bool = _Json_wrap;
var $author$project$Domain$JsonCodec$encodeTimeSlot = function (s) {
	switch (s) {
		case 0:
			return $elm$json$Json$Encode$string('Morning');
		case 1:
			return $elm$json$Json$Encode$string('Afternoon');
		case 2:
			return $elm$json$Json$Encode$string('Evening');
		default:
			return $elm$json$Json$Encode$string('Night');
	}
};
var $author$project$Domain$JsonCodec$encodeWeather = function (w) {
	switch (w) {
		case 0:
			return $elm$json$Json$Encode$string('Sunny');
		case 1:
			return $elm$json$Json$Encode$string('Cloudy');
		default:
			return $elm$json$Json$Encode$string('Rainy');
	}
};
var $author$project$Domain$JsonCodec$encodeClock = function (c) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'day',
				$elm$json$Json$Encode$int(c.ax)),
				_Utils_Tuple2(
				'maxDay',
				$elm$json$Json$Encode$int(c.aC)),
				_Utils_Tuple2(
				'slot',
				$author$project$Domain$JsonCodec$encodeTimeSlot(c.aH)),
				_Utils_Tuple2(
				'isHoliday',
				$elm$json$Json$Encode$bool(c.bl)),
				_Utils_Tuple2(
				'weather',
				$author$project$Domain$JsonCodec$encodeWeather(c.aN)),
				_Utils_Tuple2(
				'eveningRainChance',
				$elm$json$Json$Encode$int(c.bi))
			]));
};
var $elm$json$Json$Encode$null = _Json_encodeNull;
var $author$project$Domain$JsonCodec$encodeMaybe = F2(
	function (encoder, m) {
		if (!m.$) {
			var v = m.a;
			return encoder(v);
		} else {
			return $elm$json$Json$Encode$null;
		}
	});
var $author$project$Domain$JsonCodec$encodeStatKey = function (k) {
	switch (k) {
		case 0:
			return $elm$json$Json$Encode$string('Intelligence');
		case 1:
			return $elm$json$Json$Encode$string('Physique');
		default:
			return $elm$json$Json$Encode$string('Charm');
	}
};
var $author$project$Domain$JsonCodec$encodeEndingResult = function (r) {
	var tagged = F2(
		function (tag, fields) {
			return $elm$json$Json$Encode$object(
				A2(
					$elm$core$List$cons,
					_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string(tag)),
					fields));
		});
	switch (r.$) {
		case 0:
			var heroineId = r.a;
			return A2(
				tagged,
				'Romance',
				_List_fromArray(
					[
						_Utils_Tuple2(
						'heroineId',
						$elm$json$Json$Encode$string(heroineId))
					]));
		case 1:
			var ids = r.a;
			return A2(
				tagged,
				'FinalChoice',
				_List_fromArray(
					[
						_Utils_Tuple2(
						'heroineIds',
						A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, ids))
					]));
		case 2:
			var ids = r.a;
			return A2(
				tagged,
				'ShurabaSpecial',
				_List_fromArray(
					[
						_Utils_Tuple2(
						'heroineIds',
						A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, ids))
					]));
		case 3:
			var heroineId = r.a;
			return A2(
				tagged,
				'FriendBittersweet',
				_List_fromArray(
					[
						_Utils_Tuple2(
						'heroineId',
						$elm$json$Json$Encode$string(heroineId))
					]));
		case 4:
			var statKey = r.a;
			return A2(
				tagged,
				'SoloGrowth',
				_List_fromArray(
					[
						_Utils_Tuple2(
						'statKey',
						A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeStatKey, statKey))
					]));
		default:
			return A2(tagged, 'SoloPlain', _List_Nil);
	}
};
var $author$project$Domain$JsonCodec$encodeFocusSlot = function (f) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'slotIndex',
				$elm$json$Json$Encode$int(f.bz)),
				_Utils_Tuple2(
				'heroineId',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, f.ak)),
				_Utils_Tuple2(
				'cooldownRemaining',
				$elm$json$Json$Encode$int(f.aT))
			]));
};
var $author$project$Domain$JsonCodec$encodeFocus = function (f) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'maxSlots',
				$elm$json$Json$Encode$int(f.bo)),
				_Utils_Tuple2(
				'slots',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeFocusSlot, f.bA))
			]));
};
var $author$project$Domain$JsonCodec$encodeStats = function (s) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'intelligence',
				$elm$json$Json$Encode$int(s.bk)),
				_Utils_Tuple2(
				'physique',
				$elm$json$Json$Encode$int(s.bt)),
				_Utils_Tuple2(
				'charm',
				$elm$json$Json$Encode$int(s.bf))
			]));
};
var $author$project$Domain$JsonCodec$encodeChoiceCondition = function (c) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'requiredItem',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, c.cE)),
				_Utils_Tuple2(
				'minStat',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeStats, c.cm))
			]));
};
var $author$project$Domain$JsonCodec$encodeEffects = function (e) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'trustDelta',
				$elm$json$Json$Encode$int(e.cU)),
				_Utils_Tuple2(
				'staminaDelta',
				$elm$json$Json$Encode$int(e.T)),
				_Utils_Tuple2(
				'consumeItems',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, e.bZ)),
				_Utils_Tuple2(
				'grantIntelIds',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, e.bj)),
				_Utils_Tuple2(
				'grantFlags',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, e.$7)),
				_Utils_Tuple2(
				'clearFlags',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, e.da)),
				_Utils_Tuple2(
				'statRewards',
				$author$project$Domain$JsonCodec$encodeStats(e.bD))
			]));
};
var $author$project$Domain$JsonCodec$encodeChoiceOption = function (o) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'label',
				$elm$json$Json$Encode$string(o.aA)),
				_Utils_Tuple2(
				'condition',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeChoiceCondition, o.aS)),
				_Utils_Tuple2(
				'effects',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeEffects, o.de)),
				_Utils_Tuple2(
				'targetNodeId',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, o.dP))
			]));
};
var $author$project$Domain$JsonCodec$encodeSpeaker = function (sp) {
	switch (sp.$) {
		case 0:
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('Narrator'))
					]));
		case 1:
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('PlayerSpeaker'))
					]));
		case 2:
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('InnerThought'))
					]));
		default:
			var hid = sp.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('HeroineSpeaker')),
						_Utils_Tuple2(
						'id',
						$elm$json$Json$Encode$string(hid))
					]));
	}
};
var $author$project$Domain$JsonCodec$encodeDialogueNode = function (node) {
	switch (node.$) {
		case 0:
			var r = node.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('LineNode')),
						_Utils_Tuple2(
						'id',
						$elm$json$Json$Encode$string(r.c)),
						_Utils_Tuple2(
						'speaker',
						$author$project$Domain$JsonCodec$encodeSpeaker(r.v)),
						_Utils_Tuple2(
						'expression',
						A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, r.u)),
						_Utils_Tuple2(
						'sfx',
						A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, r.x)),
						_Utils_Tuple2(
						'text',
						$elm$json$Json$Encode$string(r.z)),
						_Utils_Tuple2(
						'effects',
						A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeEffects, r.de)),
						_Utils_Tuple2(
						'nextNodeId',
						A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, r.dB))
					]));
		case 1:
			var r = node.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('ChoiceNode')),
						_Utils_Tuple2(
						'id',
						$elm$json$Json$Encode$string(r.c)),
						_Utils_Tuple2(
						'choices',
						A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeChoiceOption, r.c9))
					]));
		default:
			var r = node.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'tag',
						$elm$json$Json$Encode$string('BranchNode')),
						_Utils_Tuple2(
						'id',
						$elm$json$Json$Encode$string(r.c)),
						_Utils_Tuple2(
						'requiredFlags',
						A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, r.cD)),
						_Utils_Tuple2(
						'minTrust',
						A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$int, r.dy)),
						_Utils_Tuple2(
						'trueNodeId',
						$elm$json$Json$Encode$string(r.dQ)),
						_Utils_Tuple2(
						'falseNodeId',
						$elm$json$Json$Encode$string(r.dk))
					]));
	}
};
var $author$project$Domain$JsonCodec$encodeEventStatus = function (s) {
	switch (s) {
		case 0:
			return $elm$json$Json$Encode$string('Locked');
		case 1:
			return $elm$json$Json$Encode$string('Available');
		case 2:
			return $elm$json$Json$Encode$string('Completed');
		case 3:
			return $elm$json$Json$Encode$string('Expired');
		default:
			return $elm$json$Json$Encode$string('Revoked');
	}
};
var $author$project$Domain$JsonCodec$encodeEventType = function (t) {
	if (!t) {
		return $elm$json$Json$Encode$string('Passive');
	} else {
		return $elm$json$Json$Encode$string('Active');
	}
};
var $author$project$Domain$JsonCodec$encodeEventBase = function (b) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'id',
				$elm$json$Json$Encode$string(b.c)),
				_Utils_Tuple2(
				'heroineId',
				$elm$json$Json$Encode$string(b.ak)),
				_Utils_Tuple2(
				'eventType',
				$author$project$Domain$JsonCodec$encodeEventType(b.ay)),
				_Utils_Tuple2(
				'title',
				$elm$json$Json$Encode$string(b.bG)),
				_Utils_Tuple2(
				'hintTitle',
				$elm$json$Json$Encode$string(b.dr)),
				_Utils_Tuple2(
				'status',
				$author$project$Domain$JsonCodec$encodeEventStatus(b.a8)),
				_Utils_Tuple2(
				'hideUntilFlagMet',
				$elm$json$Json$Encode$bool(b.dq)),
				_Utils_Tuple2(
				'scriptNodes',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeDialogueNode, b.dM)),
				_Utils_Tuple2(
				'entryNodeId',
				$elm$json$Json$Encode$string(b.dh))
			]));
};
var $author$project$Domain$JsonCodec$encodeActionCountRequirement = function (r) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'locationId',
				$elm$json$Json$Encode$string(r.dw)),
				_Utils_Tuple2(
				'actionId',
				$elm$json$Json$Encode$string(r.aq)),
				_Utils_Tuple2(
				'minCount',
				$elm$json$Json$Encode$int(r.ck))
			]));
};
var $author$project$Domain$JsonCodec$encodePrerequisites = function (p) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'minTrust',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$int, p.dy)),
				_Utils_Tuple2(
				'requiredIntelIds',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, p.dH)),
				_Utils_Tuple2(
				'requiredStats',
				$author$project$Domain$JsonCodec$encodeStats(p.bw)),
				_Utils_Tuple2(
				'requiredItems',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, p.dI)),
				_Utils_Tuple2(
				'requiredFlags',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, p.cD)),
				_Utils_Tuple2(
				'eventIds',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, p.di)),
				_Utils_Tuple2(
				'requiredActionCounts',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeActionCountRequirement, p.dG))
			]));
};
var $author$project$Domain$JsonCodec$encodeTimeWindow = function (t) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'minDay',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$int, t.cl)),
				_Utils_Tuple2(
				'maxDay',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$int, t.aC)),
				_Utils_Tuple2(
				'allowedSlots',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeTimeSlot, t.aO)),
				_Utils_Tuple2(
				'allowedWeathers',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeWeather, t.aP))
			]));
};
var $author$project$Domain$JsonCodec$encodeGameEvent = function (ev) {
	if (!ev.$) {
		var p = ev.a;
		return $elm$json$Json$Encode$object(
			_List_fromArray(
				[
					_Utils_Tuple2(
					'tag',
					$elm$json$Json$Encode$string('PassiveGameEvent')),
					_Utils_Tuple2(
					'base',
					$author$project$Domain$JsonCodec$encodeEventBase(p.bP)),
					_Utils_Tuple2(
					'locationId',
					$elm$json$Json$Encode$string(p.dw)),
					_Utils_Tuple2(
					'timeWindow',
					$author$project$Domain$JsonCodec$encodeTimeWindow(p.ad)),
					_Utils_Tuple2(
					'prerequisites',
					$author$project$Domain$JsonCodec$encodePrerequisites(p.a2)),
					_Utils_Tuple2(
					'revokesActiveEventIds',
					A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, p.cG))
				]));
	} else {
		var a = ev.a;
		return $elm$json$Json$Encode$object(
			_List_fromArray(
				[
					_Utils_Tuple2(
					'tag',
					$elm$json$Json$Encode$string('ActiveGameEvent')),
					_Utils_Tuple2(
					'base',
					$author$project$Domain$JsonCodec$encodeEventBase(a.bP)),
					_Utils_Tuple2(
					'prerequisites',
					$author$project$Domain$JsonCodec$encodePrerequisites(a.a2))
				]));
	}
};
var $author$project$Domain$JsonCodec$encodeScheduleRule = function (r) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'isHoliday',
				$elm$json$Json$Encode$bool(r.bl)),
				_Utils_Tuple2(
				'slot',
				$author$project$Domain$JsonCodec$encodeTimeSlot(r.aH)),
				_Utils_Tuple2(
				'allowedWeathers',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeWeather, r.aP)),
				_Utils_Tuple2(
				'locationId',
				$elm$json$Json$Encode$string(r.dw))
			]));
};
var $author$project$Domain$JsonCodec$encodeHeroine = function (h) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'id',
				$elm$json$Json$Encode$string(h.c)),
				_Utils_Tuple2(
				'name',
				$elm$json$Json$Encode$string(h.co)),
				_Utils_Tuple2(
				'alias',
				$elm$json$Json$Encode$string(h.c5)),
				_Utils_Tuple2(
				'nameIntelId',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, h.dz)),
				_Utils_Tuple2(
				'aliasIntelId',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$string, h.c6)),
				_Utils_Tuple2(
				'bio',
				$elm$json$Json$Encode$string(h.bc)),
				_Utils_Tuple2(
				'trust',
				$elm$json$Json$Encode$int(h.dR)),
				_Utils_Tuple2(
				'unlockedIntelIds',
				A2(
					$elm$json$Json$Encode$list,
					$elm$json$Json$Encode$string,
					$elm$core$Set$toList(h.cX))),
				_Utils_Tuple2(
				'schedule',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeScheduleRule, h.dK)),
				_Utils_Tuple2(
				'icebreakerEventId',
				$elm$json$Json$Encode$string(h.ds)),
				_Utils_Tuple2(
				'finalRelationshipEventId',
				$elm$json$Json$Encode$string(h.dm)),
				_Utils_Tuple2(
				'negativeFlagIds',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, h.dA))
			]));
};
var $author$project$Domain$JsonCodec$encodeIntelCategory = function (c) {
	switch (c) {
		case 0:
			return $elm$json$Json$Encode$string('ScheduleIntel');
		case 1:
			return $elm$json$Json$Encode$string('PreferenceIntel');
		case 2:
			return $elm$json$Json$Encode$string('SecretIntel');
		case 3:
			return $elm$json$Json$Encode$string('NameIntel');
		default:
			return $elm$json$Json$Encode$string('AliasIntel');
	}
};
var $author$project$Domain$JsonCodec$encodeIntel = function (i) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'id',
				$elm$json$Json$Encode$string(i.c)),
				_Utils_Tuple2(
				'heroineId',
				$elm$json$Json$Encode$string(i.ak)),
				_Utils_Tuple2(
				'category',
				$author$project$Domain$JsonCodec$encodeIntelCategory(i.as)),
				_Utils_Tuple2(
				'summary',
				$elm$json$Json$Encode$string(i.a9))
			]));
};
var $author$project$Domain$JsonCodec$encodeMapAction = function (a) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'id',
				$elm$json$Json$Encode$string(a.c)),
				_Utils_Tuple2(
				'label',
				$elm$json$Json$Encode$string(a.aA)),
				_Utils_Tuple2(
				'costTimeSlots',
				$elm$json$Json$Encode$int(a.bh)),
				_Utils_Tuple2(
				'staminaDelta',
				$elm$json$Json$Encode$int(a.T)),
				_Utils_Tuple2(
				'moneyDelta',
				$elm$json$Json$Encode$int(a.bq)),
				_Utils_Tuple2(
				'statRewards',
				$author$project$Domain$JsonCodec$encodeStats(a.bD)),
				_Utils_Tuple2(
				'grantIntelIds',
				A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, a.bj))
			]));
};
var $author$project$Domain$JsonCodec$encodeShopCategory = function (c) {
	switch (c) {
		case 0:
			return $elm$json$Json$Encode$string('EventKey');
		case 1:
			return $elm$json$Json$Encode$string('StaminaSupply');
		case 2:
			return $elm$json$Json$Encode$string('ApologyGift');
		case 3:
			return $elm$json$Json$Encode$string('EfficiencyGear');
		default:
			return $elm$json$Json$Encode$string('IntelGuide');
	}
};
var $author$project$Domain$JsonCodec$encodeShopItem = function (i) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'itemId',
				$elm$json$Json$Encode$string(i.Q)),
				_Utils_Tuple2(
				'name',
				$elm$json$Json$Encode$string(i.co)),
				_Utils_Tuple2(
				'price',
				$elm$json$Json$Encode$int(i.a4)),
				_Utils_Tuple2(
				'category',
				$author$project$Domain$JsonCodec$encodeShopCategory(i.as)),
				_Utils_Tuple2(
				'staminaRestore',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$int, i.cL)),
				_Utils_Tuple2(
				'dailyUseLimit',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $elm$json$Json$Encode$int, i.aw)),
				_Utils_Tuple2(
				'description',
				$elm$json$Json$Encode$string(i.m))
			]));
};
var $author$project$Domain$JsonCodec$encodeLocation = function (l) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'id',
				$elm$json$Json$Encode$string(l.c)),
				_Utils_Tuple2(
				'name',
				$elm$json$Json$Encode$string(l.co)),
				_Utils_Tuple2(
				'availableActions',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeMapAction, l.bL)),
				_Utils_Tuple2(
				'shopItems',
				A2($elm$json$Json$Encode$list, $author$project$Domain$JsonCodec$encodeShopItem, l.aG))
			]));
};
var $author$project$Domain$JsonCodec$encodePlayer = function (p) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'stamina',
				$elm$json$Json$Encode$int(p.an)),
				_Utils_Tuple2(
				'maxStamina',
				$elm$json$Json$Encode$int(p.aD)),
				_Utils_Tuple2(
				'money',
				$elm$json$Json$Encode$int(p.a1)),
				_Utils_Tuple2(
				'stats',
				$author$project$Domain$JsonCodec$encodeStats(p.ao)),
				_Utils_Tuple2(
				'inventory',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $elm$json$Json$Encode$int, p.cg)),
				_Utils_Tuple2(
				'flags',
				A2(
					$elm$json$Json$Encode$list,
					$elm$json$Json$Encode$string,
					$elm$core$Set$toList(p.dn)))
			]));
};
var $author$project$Domain$JsonCodec$encodeGameState = function (s) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'clock',
				$author$project$Domain$JsonCodec$encodeClock(s.at)),
				_Utils_Tuple2(
				'player',
				$author$project$Domain$JsonCodec$encodePlayer(s.dF)),
				_Utils_Tuple2(
				'focus',
				$author$project$Domain$JsonCodec$encodeFocus(s.b7)),
				_Utils_Tuple2(
				'heroines',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $author$project$Domain$JsonCodec$encodeHeroine, s.cb)),
				_Utils_Tuple2(
				'locations',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $author$project$Domain$JsonCodec$encodeLocation, s.dx)),
				_Utils_Tuple2(
				'events',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $author$project$Domain$JsonCodec$encodeGameEvent, s.aj)),
				_Utils_Tuple2(
				'intels',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $author$project$Domain$JsonCodec$encodeIntel, s.cf)),
				_Utils_Tuple2(
				'activeDialogue',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeActiveDialogue, s.c4)),
				_Utils_Tuple2(
				'lastSettlement',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeSettlement, s.dv)),
				_Utils_Tuple2(
				'endingResult',
				A2($author$project$Domain$JsonCodec$encodeMaybe, $author$project$Domain$JsonCodec$encodeEndingResult, s.dg)),
				_Utils_Tuple2(
				'dailySupplyUses',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $elm$json$Json$Encode$int, s.b0)),
				_Utils_Tuple2(
				'currentLocationId',
				$elm$json$Json$Encode$string(s.b$)),
				_Utils_Tuple2(
				'rngSeed',
				$elm$json$Json$Encode$int(s.cH)),
				_Utils_Tuple2(
				'itemNames',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $elm$json$Json$Encode$string, s.ci)),
				_Utils_Tuple2(
				'actionCounts',
				A3($elm$json$Json$Encode$dict, $elm$core$Basics$identity, $elm$json$Json$Encode$int, s.c3))
			]));
};
var $author$project$Domain$Save$encodePayload = F2(
	function (slot, state) {
		return $elm$json$Json$Encode$object(
			_List_fromArray(
				[
					_Utils_Tuple2(
					'slot',
					$elm$json$Json$Encode$int(slot)),
					_Utils_Tuple2(
					'state',
					$author$project$Domain$JsonCodec$encodeGameState(state))
				]));
	});
var $elm$core$Basics$neq = _Utils_notEqual;
var $author$project$Main$saveSlot = _Platform_outgoingPort('saveSlot', $elm$core$Basics$identity);
var $author$project$Main$autoSaveCmd = F2(
	function (before, after) {
		if ((before.S === 1) && (!_Utils_eq(before.bE, after.bE))) {
			var _v0 = after.ag;
			if (!_v0.$) {
				var slot = _v0.a;
				return $author$project$Main$saveSlot(
					A2($author$project$Domain$Save$encodePayload, slot, after.bE));
			} else {
				return $elm$core$Platform$Cmd$none;
			}
		} else {
			return $elm$core$Platform$Cmd$none;
		}
	});
var $author$project$Main$desiredBgm = function (model) {
	var _v0 = model.S;
	if (!_v0) {
		return 'bgm_romance';
	} else {
		var _v1 = model.e;
		if (_v1.$ === 4) {
			return 'bgm_ending';
		} else {
			var _v2 = model.g;
			if (!_v2.$) {
				return 'bgm_romance';
			} else {
				return 'bgm_campus';
			}
		}
	}
};
var $author$project$Main$LocationMode = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$RequireRevokeConfirm = 5;
var $author$project$Main$TestPlayback = {$: 0};
var $author$project$Main$TitleLoadSlot = 2;
var $author$project$Main$TitleNewSlot = 1;
var $author$project$Domain$Types$ActionSuccess = function (a) {
	return {$: 0, a: a};
};
var $author$project$Domain$Types$StayMap = 0;
var $author$project$Domain$Engine$acknowledgeSettlement = function (state) {
	return _Utils_Tuple2(
		_Utils_update(
			state,
			{dv: $elm$core$Maybe$Nothing}),
		$author$project$Domain$Types$ActionSuccess(
			{h: 0, p: $elm$core$Maybe$Nothing}));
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
var $author$project$Main$playSfx = _Platform_outgoingPort('playSfx', $elm$json$Json$Encode$string);
var $author$project$Main$applyResult = F2(
	function (model, _v0) {
		var newState = _v0.a;
		var result = _v0.b;
		if (!result.$) {
			var nextScreen = result.a.h;
			var toastMessage = result.a.p;
			var sfx = function () {
				switch (nextScreen) {
					case 2:
						return 'sfx_settlement';
					case 3:
						return 'sfx_confirm';
					default:
						return 'sfx_action';
				}
			}();
			return _Utils_Tuple2(
				_Utils_update(
					model,
					{
						e: A2($author$project$Main$modeFor, nextScreen, model.e),
						k: $elm$core$Maybe$Nothing,
						bE: newState,
						d: toastMessage
					}),
				$author$project$Main$playSfx(sfx));
		} else {
			var reason = result.a.b;
			var message = result.a.a;
			var prompt = (reason === 5) ? model.k : $elm$core$Maybe$Nothing;
			return _Utils_Tuple2(
				_Utils_update(
					model,
					{
						k: prompt,
						d: $elm$core$Maybe$Just(message)
					}),
				$author$project$Main$playSfx('sfx_error'));
		}
	});
var $author$project$Domain$Types$ActionFailure = function (a) {
	return {$: 1, a: a};
};
var $author$project$Domain$Types$ConditionNotMet = 4;
var $author$project$Domain$Types$InsufficientMoney = 1;
var $author$project$Domain$Types$InvalidAction = 6;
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
var $author$project$Domain$Engine$buyItem = F3(
	function (state, itemId, quantity) {
		if (quantity <= 0) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '購買數量必須大於 0', b: 6}));
		} else {
			var _v0 = A2($elm$core$Dict$get, state.b$, state.dx);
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
							return _Utils_eq(i.Q, itemId);
						},
						location.aG));
				if (_v1.$ === 1) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '此地點沒有販售該物品', b: 4}));
				} else {
					var item = _v1.a;
					var cost = item.a4 * quantity;
					if (_Utils_cmp(state.dF.a1, cost) < 0) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{
									a: '金錢不足，需要 ¥' + $elm$core$String$fromInt(cost),
									b: 1
								}));
					} else {
						var player = state.dF;
						var updatedPlayer = _Utils_update(
							player,
							{
								cg: A3($author$project$Domain$Engine$addItem, itemId, quantity, player.cg),
								a1: player.a1 - cost
							});
						var flags = (item.as === 3) ? A2($elm$core$Set$insert, 'FLAG_GEAR_BOOST', player.dn) : player.dn;
						var updatedPlayer2 = _Utils_update(
							updatedPlayer,
							{dn: flags});
						return _Utils_Tuple2(
							_Utils_update(
								state,
								{dF: updatedPlayer2}),
							$author$project$Domain$Types$ActionSuccess(
								{
									h: 0,
									p: $elm$core$Maybe$Just(
										'已購買 ' + (item.co + (' ×' + $elm$core$String$fromInt(quantity))))
								}));
					}
				}
			}
		}
	});
var $author$project$Main$clearActiveDialogue = function (state) {
	return _Utils_update(
		state,
		{c4: $elm$core$Maybe$Nothing});
};
var $author$project$Domain$Types$GameState = function (clock) {
	return function (player) {
		return function (focus) {
			return function (heroines) {
				return function (locations) {
					return function (events) {
						return function (intels) {
							return function (activeDialogue) {
								return function (lastSettlement) {
									return function (endingResult) {
										return function (dailySupplyUses) {
											return function (currentLocationId) {
												return function (rngSeed) {
													return function (itemNames) {
														return function (actionCounts) {
															return {c3: actionCounts, c4: activeDialogue, at: clock, b$: currentLocationId, b0: dailySupplyUses, dg: endingResult, aj: events, b7: focus, cb: heroines, cf: intels, ci: itemNames, dv: lastSettlement, dx: locations, dF: player, cH: rngSeed};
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
		};
	};
};
var $author$project$Domain$Types$ActiveDialogue = F3(
	function (eventId, currentNodeId, settlementBuffer) {
		return {dc: currentNodeId, B: eventId, a6: settlementBuffer};
	});
var $author$project$Domain$Types$Settlement = F6(
	function (eventTitle, trustDelta, staminaDelta, consumedItems, unlockedIntelSummaries, revokedEventTitles) {
		return {bg: consumedItems, ai: eventTitle, bx: revokedEventTitles, T: staminaDelta, cU: trustDelta, bH: unlockedIntelSummaries};
	});
var $author$project$Domain$JsonCodec$decodeSettlement = A7(
	$elm$json$Json$Decode$map6,
	$author$project$Domain$Types$Settlement,
	A2($elm$json$Json$Decode$field, 'eventTitle', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'trustDelta', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'staminaDelta', $elm$json$Json$Decode$int),
	A2(
		$elm$json$Json$Decode$field,
		'consumedItems',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'unlockedIntelSummaries',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)),
	A2(
		$elm$json$Json$Decode$field,
		'revokedEventTitles',
		$elm$json$Json$Decode$list($elm$json$Json$Decode$string)));
var $author$project$Domain$JsonCodec$decodeActiveDialogue = A4(
	$elm$json$Json$Decode$map3,
	$author$project$Domain$Types$ActiveDialogue,
	A2($elm$json$Json$Decode$field, 'eventId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'currentNodeId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'settlementBuffer', $author$project$Domain$JsonCodec$decodeSettlement));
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
var $author$project$Domain$Types$SoloGrowth = function (a) {
	return {$: 4, a: a};
};
var $author$project$Domain$Types$SoloPlain = {$: 5};
var $author$project$Domain$Types$Charm = 2;
var $author$project$Domain$Types$Intelligence = 0;
var $author$project$Domain$Types$Physique = 1;
var $author$project$Domain$JsonCodec$decodeStatKey = A2(
	$elm$json$Json$Decode$andThen,
	function (s) {
		switch (s) {
			case 'Intelligence':
				return $elm$json$Json$Decode$succeed(0);
			case 'Physique':
				return $elm$json$Json$Decode$succeed(1);
			case 'Charm':
				return $elm$json$Json$Decode$succeed(2);
			default:
				return $elm$json$Json$Decode$fail('Unknown StatKey: ' + s);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$JsonCodec$decodeEndingResult = A2(
	$elm$json$Json$Decode$andThen,
	function (tag) {
		switch (tag) {
			case 'Romance':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Types$Romance,
					A2($elm$json$Json$Decode$field, 'heroineId', $elm$json$Json$Decode$string));
			case 'FinalChoice':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Types$FinalChoice,
					A2(
						$elm$json$Json$Decode$field,
						'heroineIds',
						$elm$json$Json$Decode$list($elm$json$Json$Decode$string)));
			case 'ShurabaSpecial':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Types$ShurabaSpecial,
					A2(
						$elm$json$Json$Decode$field,
						'heroineIds',
						$elm$json$Json$Decode$list($elm$json$Json$Decode$string)));
			case 'FriendBittersweet':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Types$FriendBittersweet,
					A2($elm$json$Json$Decode$field, 'heroineId', $elm$json$Json$Decode$string));
			case 'SoloGrowth':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Types$SoloGrowth,
					A2(
						$elm$json$Json$Decode$field,
						'statKey',
						$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeStatKey)));
			case 'SoloPlain':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Types$SoloPlain);
			default:
				return $elm$json$Json$Decode$fail('Unknown EndingResult: ' + tag);
		}
	},
	A2($elm$json$Json$Decode$field, 'tag', $elm$json$Json$Decode$string));
var $author$project$Domain$JsonCodec$decodeGameState = A2(
	$author$project$Domain$JsonCodec$andMap,
	A2(
		$elm$json$Json$Decode$map,
		$elm$core$Maybe$withDefault($elm$core$Dict$empty),
		$elm$json$Json$Decode$maybe(
			A2(
				$elm$json$Json$Decode$field,
				'actionCounts',
				$elm$json$Json$Decode$dict($elm$json$Json$Decode$int)))),
	A2(
		$author$project$Domain$JsonCodec$andMap,
		A2(
			$elm$json$Json$Decode$field,
			'itemNames',
			$elm$json$Json$Decode$dict($elm$json$Json$Decode$string)),
		A2(
			$author$project$Domain$JsonCodec$andMap,
			A2($elm$json$Json$Decode$field, 'rngSeed', $elm$json$Json$Decode$int),
			A2(
				$author$project$Domain$JsonCodec$andMap,
				A2($elm$json$Json$Decode$field, 'currentLocationId', $elm$json$Json$Decode$string),
				A2(
					$author$project$Domain$JsonCodec$andMap,
					A2(
						$elm$json$Json$Decode$field,
						'dailySupplyUses',
						$elm$json$Json$Decode$dict($elm$json$Json$Decode$int)),
					A2(
						$author$project$Domain$JsonCodec$andMap,
						A2(
							$elm$json$Json$Decode$field,
							'endingResult',
							$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeEndingResult)),
						A2(
							$author$project$Domain$JsonCodec$andMap,
							A2(
								$elm$json$Json$Decode$field,
								'lastSettlement',
								$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeSettlement)),
							A2(
								$author$project$Domain$JsonCodec$andMap,
								A2(
									$elm$json$Json$Decode$field,
									'activeDialogue',
									$elm$json$Json$Decode$maybe($author$project$Domain$JsonCodec$decodeActiveDialogue)),
								A2(
									$author$project$Domain$JsonCodec$andMap,
									A2(
										$elm$json$Json$Decode$field,
										'intels',
										$elm$json$Json$Decode$dict($author$project$Domain$JsonCodec$decodeIntel)),
									A2(
										$author$project$Domain$JsonCodec$andMap,
										A2(
											$elm$json$Json$Decode$field,
											'events',
											$elm$json$Json$Decode$dict($author$project$Domain$JsonCodec$decodeGameEvent)),
										A2(
											$author$project$Domain$JsonCodec$andMap,
											A2(
												$elm$json$Json$Decode$field,
												'locations',
												$elm$json$Json$Decode$dict($author$project$Domain$JsonCodec$decodeLocation)),
											A2(
												$author$project$Domain$JsonCodec$andMap,
												A2(
													$elm$json$Json$Decode$field,
													'heroines',
													$elm$json$Json$Decode$dict($author$project$Domain$JsonCodec$decodeHeroine)),
												A2(
													$author$project$Domain$JsonCodec$andMap,
													A2($elm$json$Json$Decode$field, 'focus', $author$project$Domain$JsonCodec$decodeFocus),
													A2(
														$author$project$Domain$JsonCodec$andMap,
														A2($elm$json$Json$Decode$field, 'player', $author$project$Domain$JsonCodec$decodePlayer),
														A2(
															$author$project$Domain$JsonCodec$andMap,
															A2($elm$json$Json$Decode$field, 'clock', $author$project$Domain$JsonCodec$decodeClock),
															$elm$json$Json$Decode$succeed($author$project$Domain$Types$GameState))))))))))))))));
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
var $author$project$Domain$Save$decodeEntry = A4(
	$elm$json$Json$Decode$map3,
	F3(
		function (slot, savedAt, state) {
			return A2(
				$elm$core$Maybe$map,
				function (s) {
					return {cI: savedAt, aH: slot, bE: s};
				},
				state);
		}),
	A2($elm$json$Json$Decode$field, 'slot', $elm$json$Json$Decode$int),
	A2(
		$elm$json$Json$Decode$map,
		$elm$core$Maybe$withDefault(''),
		$elm$json$Json$Decode$maybe(
			A2($elm$json$Json$Decode$field, 'savedAt', $elm$json$Json$Decode$string))),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'state', $author$project$Domain$JsonCodec$decodeGameState)));
var $author$project$Domain$Save$decodeStore = A3(
	$elm$json$Json$Decode$map2,
	F2(
		function (lastSlot, entries) {
			return {
				aV: A2($elm$core$List$filterMap, $elm$core$Basics$identity, entries),
				a_: lastSlot
			};
		}),
	A2(
		$elm$json$Json$Decode$field,
		'lastSlot',
		$elm$json$Json$Decode$maybe($elm$json$Json$Decode$int)),
	A2(
		$elm$json$Json$Decode$field,
		'slots',
		$elm$json$Json$Decode$list($author$project$Domain$Save$decodeEntry)));
var $author$project$Stage$Script$Bob = 2;
var $author$project$Stage$Script$BranchBeat = function (a) {
	return {$: 2, a: a};
};
var $author$project$Stage$Script$Character = function (a) {
	return {$: 3, a: a};
};
var $author$project$Stage$Script$ChoiceBeat = function (a) {
	return {$: 1, a: a};
};
var $author$project$Stage$Script$FlowEnd = {$: 2};
var $author$project$Stage$Script$Goto = function (a) {
	return {$: 1, a: a};
};
var $author$project$Stage$Script$HasVar = function (a) {
	return {$: 0, a: a};
};
var $author$project$Stage$Script$Jump = 0;
var $author$project$Stage$Script$LeanIn = 6;
var $author$project$Stage$Script$LineBeat = function (a) {
	return {$: 0, a: a};
};
var $author$project$Stage$Script$Narrator = {$: 0};
var $author$project$Stage$Script$NextBeat = {$: 0};
var $author$project$Stage$Script$Pop = 8;
var $author$project$Stage$Script$Recoil = 5;
var $author$project$Stage$Script$SetVar = function (a) {
	return {$: 0, a: a};
};
var $author$project$Stage$Script$Shake = 1;
var $author$project$Stage$Script$Sink = 4;
var $author$project$Stage$Script$Sway = 7;
var $author$project$Domain$ImageManifest$assetUrl = function (relPath) {
	return './assets/' + relPath;
};
var $author$project$Domain$ImageManifest$avatarUrl = F2(
	function (manifest, heroineId) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Domain$ImageManifest$assetUrl,
			A2($elm$core$Dict$get, heroineId, manifest.aQ));
	});
var $author$project$Domain$ImageManifest$sceneUrl = F2(
	function (manifest, locationId) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Domain$ImageManifest$assetUrl,
			A2($elm$core$Dict$get, locationId, manifest.a5));
	});
var $author$project$Domain$ImageManifest$standUrl = F2(
	function (manifest, heroineId) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Domain$ImageManifest$assetUrl,
			A2($elm$core$Dict$get, heroineId, manifest.a7));
	});
var $author$project$Contract$StageAdapter$demoScript = function (images) {
	var heroineId = 'h_lin';
	return {
		bO: A2($author$project$Domain$ImageManifest$sceneUrl, images, 'loc_park'),
		bR: _List_fromArray(
			[
				$author$project$Stage$Script$LineBeat(
				{u: $elm$core$Maybe$Nothing, c: 'd1', C: _List_Nil, q: $author$project$Stage$Script$NextBeat, x: $elm$core$Maybe$Nothing, v: $author$project$Stage$Script$Narrator, z: '（示範腳本）公園的長椅上，林詩涵正抱著一本書等你。'}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('生氣'),
					c: 'd2',
					C: _List_fromArray(
						[
							{H: heroineId, L: 0}
						]),
					q: $author$project$Stage$Script$NextBeat,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '你遲到了整整十分鐘！'
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('害羞'),
					c: 'd3',
					C: _List_fromArray(
						[
							{H: heroineId, L: 1}
						]),
					q: $author$project$Stage$Script$NextBeat,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '不過……看你跑得滿頭大汗，就算了吧。'
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('微笑'),
					c: 'd4',
					C: _List_fromArray(
						[
							{H: heroineId, L: 2}
						]),
					q: $author$project$Stage$Script$NextBeat,
					x: $elm$core$Maybe$Just('soft_chime'),
					v: $author$project$Stage$Script$Character(heroineId),
					z: '今天的天氣真好呢。'
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('驚訝'),
					c: 'd5',
					C: _List_fromArray(
						[
							{H: heroineId, L: 5}
						]),
					q: $author$project$Stage$Script$NextBeat,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '欸？你、你剛才說什麼？'
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('難過'),
					c: 'd6',
					C: _List_fromArray(
						[
							{H: heroineId, L: 4}
						]),
					q: $author$project$Stage$Script$NextBeat,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '……原來是這樣啊。'
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('認真'),
					c: 'd7',
					C: _List_fromArray(
						[
							{H: heroineId, L: 6}
						]),
					q: $author$project$Stage$Script$NextBeat,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '那，我們走吧。'
				}),
				$author$project$Stage$Script$ChoiceBeat(
				{
					c: 'd8',
					cr: _List_fromArray(
						[
							{
							aU: true,
							aX: 0,
							aA: '牽起她的手',
							a0: $elm$core$Maybe$Nothing,
							q: $author$project$Stage$Script$Goto('d9'),
							bb: _List_fromArray(
								[
									$author$project$Stage$Script$SetVar('DEMO_HAND')
								])
						},
							{
							aU: true,
							aX: 1,
							aA: '假裝沒聽見',
							a0: $elm$core$Maybe$Nothing,
							q: $author$project$Stage$Script$Goto('d9'),
							bb: _List_Nil
						},
							{
							aU: false,
							aX: 2,
							aA: '（需要：勇氣徽章）',
							a0: $elm$core$Maybe$Just('需要道具：勇氣徽章'),
							q: $author$project$Stage$Script$Goto('d9'),
							bb: _List_Nil
						}
						]),
					cy: $elm$core$Maybe$Just('你的回應是……')
				}),
				$author$project$Stage$Script$BranchBeat(
				{
					aS: $author$project$Stage$Script$HasVar('DEMO_HAND'),
					b5: $author$project$Stage$Script$Goto('d11'),
					c: 'd9',
					cT: $author$project$Stage$Script$Goto('d10')
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('害羞'),
					c: 'd10',
					C: _List_fromArray(
						[
							{H: heroineId, L: 7}
						]),
					q: $author$project$Stage$Script$FlowEnd,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '……你的手，好暖。'
				}),
				$author$project$Stage$Script$LineBeat(
				{
					u: $elm$core$Maybe$Just('生氣'),
					c: 'd11',
					C: _List_fromArray(
						[
							{H: heroineId, L: 8}
						]),
					q: $author$project$Stage$Script$FlowEnd,
					x: $elm$core$Maybe$Nothing,
					v: $author$project$Stage$Script$Character(heroineId),
					z: '哼，那就各自走吧。'
				})
			]),
		bV: _List_fromArray(
			[
				{
				bN: A2($author$project$Domain$ImageManifest$avatarUrl, images, heroineId),
				c: heroineId,
				co: '林詩涵',
				cN: A2($author$project$Domain$ImageManifest$standUrl, images, heroineId)
			}
			]),
		c: 'demo_stage',
		ce: $elm$core$Dict$empty,
		bG: '播放器示範腳本'
	};
};
var $elm$core$Dict$member = F2(
	function (key, dict) {
		var _v0 = A2($elm$core$Dict$get, key, dict);
		if (!_v0.$) {
			return true;
		} else {
			return false;
		}
	});
var $author$project$Domain$Engine$enterLocation = F2(
	function (locationId, state) {
		return A2($elm$core$Dict$member, locationId, state.dx) ? _Utils_Tuple2(
			_Utils_update(
				state,
				{b$: locationId}),
			$author$project$Domain$Types$ActionSuccess(
				{h: 0, p: $elm$core$Maybe$Nothing})) : _Utils_Tuple2(
			state,
			$author$project$Domain$Types$ActionFailure(
				{a: '無效的地點', b: 6}));
	});
var $author$project$Domain$Save$entryAt = F2(
	function (slot, store) {
		return $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (e) {
					return _Utils_eq(e.aH, slot);
				},
				store.aV));
	});
var $author$project$Domain$Types$InsufficientStamina = 0;
var $author$project$Domain$Types$actionCountKey = F2(
	function (locationId, actionId) {
		return locationId + ('|' + actionId);
	});
var $author$project$Domain$Types$ShowEnding = 3;
var $elm$core$Basics$ge = _Utils_ge;
var $elm$core$Basics$modBy = _Basics_modBy;
var $author$project$Domain$Engine$checkIsHoliday = function (day) {
	return A2($elm$core$Basics$modBy, 7, day - 1) >= 5;
};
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
var $elm$core$Tuple$second = function (_v0) {
	var y = _v0.b;
	return y;
};
var $author$project$Domain$Engine$evaluateSoloEnding = function (player) {
	var stats = player.ao;
	var pairs = _List_fromArray(
		[
			_Utils_Tuple2(0, stats.bk),
			_Utils_Tuple2(1, stats.bt),
			_Utils_Tuple2(2, stats.bf)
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
	return ((best.b >= 30) || (player.a1 >= 10000)) ? $author$project$Domain$Types$SoloGrowth(best.a) : $author$project$Domain$Types$SoloPlain;
};
var $elm$core$Set$member = F2(
	function (key, _v0) {
		var dict = _v0;
		return A2($elm$core$Dict$member, key, dict);
	});
var $author$project$Domain$Engine$hasExclusiveCommitmentConflict = F2(
	function (state, candidates) {
		var exclusiveFlags = A2(
			$elm$core$List$filterMap,
			function (h) {
				var flag = 'FLAG_EXCLUSIVE_' + h.c;
				return A2($elm$core$Set$member, flag, state.dF.dn) ? $elm$core$Maybe$Just(flag) : $elm$core$Maybe$Nothing;
			},
			candidates);
		return $elm$core$List$length(exclusiveFlags) >= 2;
	});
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
var $author$project$Domain$Engine$hasNegativeFlag = F2(
	function (state, heroineId) {
		var _v0 = A2($elm$core$Dict$get, heroineId, state.cb);
		if (_v0.$ === 1) {
			return false;
		} else {
			var heroine = _v0.a;
			return A2(
				$elm$core$List$any,
				function (flag) {
					return A2($elm$core$Set$member, flag, state.dF.dn);
				},
				heroine.dA);
		}
	});
var $elm$core$Basics$negate = function (n) {
	return -n;
};
var $elm$core$Basics$not = _Basics_not;
var $elm$core$List$sortBy = _List_sortBy;
var $author$project$Domain$Types$baseOf = function (ev) {
	if (!ev.$) {
		var p = ev.a;
		return p.bP;
	} else {
		var a = ev.a;
		return a.bP;
	}
};
var $author$project$Domain$Types$statusOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).a8;
};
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
		var _v2 = A2($elm$core$Dict$get, id, state.aj);
		if (_v2.$ === 1) {
			return false;
		} else {
			var ev = _v2.a;
			return $author$project$Domain$Types$statusOf(ev) === 2;
		}
	};
	var classify = function (heroine) {
		return (isCompleted(heroine.dm) && ((heroine.dR >= 80) && (!A2($author$project$Domain$Engine$hasNegativeFlag, state, heroine.c)))) ? _Utils_Tuple2(
			$elm$core$Maybe$Just(heroine),
			$elm$core$Maybe$Nothing) : ((isCompleted(heroine.ds) && (heroine.dR >= 45)) ? _Utils_Tuple2(
			$elm$core$Maybe$Nothing,
			$elm$core$Maybe$Just(heroine)) : _Utils_Tuple2($elm$core$Maybe$Nothing, $elm$core$Maybe$Nothing));
	};
	var results = A2(
		$elm$core$List$map,
		classify,
		$elm$core$Dict$values(state.cb));
	var friendCandidates = A2(
		$elm$core$List$sortBy,
		function (h) {
			return -h.dR;
		},
		A2($elm$core$List$filterMap, $elm$core$Tuple$second, results));
	var romanceCandidates = A2($elm$core$List$filterMap, $elm$core$Tuple$first, results);
	if ($elm$core$List$length(romanceCandidates) >= 2) {
		return A2($author$project$Domain$Engine$hasExclusiveCommitmentConflict, state, romanceCandidates) ? $author$project$Domain$Types$ShurabaSpecial(
			A2(
				$elm$core$List$map,
				function ($) {
					return $.c;
				},
				romanceCandidates)) : $author$project$Domain$Types$FinalChoice(
			A2(
				$elm$core$List$map,
				function ($) {
					return $.c;
				},
				romanceCandidates));
	} else {
		if (romanceCandidates.b && (!romanceCandidates.b.b)) {
			var single = romanceCandidates.a;
			return $author$project$Domain$Types$Romance(single.c);
		} else {
			if (friendCandidates.b) {
				var first = friendCandidates.a;
				return $author$project$Domain$Types$FriendBittersweet(first.c);
			} else {
				return $author$project$Domain$Engine$evaluateSoloEnding(state.dF);
			}
		}
	}
};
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
				{a8: status});
		};
		if (!ev.$) {
			var p = ev.a;
			return $author$project$Domain$Types$PassiveGameEvent(
				_Utils_update(
					p,
					{
						bP: updateBase(p.bP)
					}));
		} else {
			var a = ev.a;
			return $author$project$Domain$Types$ActiveGameEvent(
				_Utils_update(
					a,
					{
						bP: updateBase(a.bP)
					}));
		}
	});
var $author$project$Domain$Engine$expirePassiveEvents = function (state) {
	return _Utils_update(
		state,
		{
			aj: A2(
				$elm$core$Dict$map,
				F2(
					function (_v0, ev) {
						if (!ev.$) {
							var p = ev.a;
							var isOpen = (!p.bP.a8) || (p.bP.a8 === 1);
							var expired = function () {
								var _v2 = p.ad.aC;
								if (!_v2.$) {
									var maxDay = _v2.a;
									return _Utils_cmp(state.at.ax, maxDay) > 0;
								} else {
									return false;
								}
							}();
							return (isOpen && expired) ? A2($author$project$Domain$Types$withStatus, 3, ev) : ev;
						} else {
							return ev;
						}
					}),
				state.aj)
		});
};
var $elm$core$List$all = F2(
	function (isOkay, list) {
		return !A2(
			$elm$core$List$any,
			A2($elm$core$Basics$composeL, $elm$core$Basics$not, isOkay),
			list);
	});
var $elm$core$List$isEmpty = function (xs) {
	if (!xs.b) {
		return true;
	} else {
		return false;
	}
};
var $author$project$Domain$Engine$itemCount = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			0,
			A2($elm$core$Dict$get, itemId, state.dF.cg));
	});
var $author$project$Domain$Engine$meetsStats = F2(
	function (current, required) {
		return (_Utils_cmp(current.bk, required.bk) > -1) && ((_Utils_cmp(current.bt, required.bt) > -1) && (_Utils_cmp(current.bf, required.bf) > -1));
	});
var $author$project$Domain$Types$prereqsOf = function (ev) {
	if (!ev.$) {
		var p = ev.a;
		return p.a2;
	} else {
		var a = ev.a;
		return a.a2;
	}
};
var $author$project$Domain$Engine$evaluatePrerequisites = F2(
	function (state, ev) {
		var windowOk = function () {
			if (!ev.$) {
				var p = ev.a;
				var minDayOk = function () {
					var _v6 = p.ad.cl;
					if (_v6.$ === 1) {
						return true;
					} else {
						var d = _v6.a;
						return _Utils_cmp(state.at.ax, d) > -1;
					}
				}();
				var maxDayOk = function () {
					var _v5 = p.ad.aC;
					if (_v5.$ === 1) {
						return true;
					} else {
						var d = _v5.a;
						return _Utils_cmp(state.at.ax, d) < 1;
					}
				}();
				return minDayOk && maxDayOk;
			} else {
				return true;
			}
		}();
		var pre = $author$project$Domain$Types$prereqsOf(ev);
		var statsOk = A2($author$project$Domain$Engine$meetsStats, state.dF.ao, pre.bw);
		var itemsOk = A2(
			$elm$core$List$all,
			function (id) {
				return A2($author$project$Domain$Engine$itemCount, state, id) > 0;
			},
			pre.dI);
		var flagsOk = A2(
			$elm$core$List$all,
			function (f) {
				return A2($elm$core$Set$member, f, state.dF.dn);
			},
			pre.cD);
		var eventsOk = A2(
			$elm$core$List$all,
			function (id) {
				var _v3 = A2($elm$core$Dict$get, id, state.aj);
				if (!_v3.$) {
					var target = _v3.a;
					return $author$project$Domain$Types$statusOf(target) === 2;
				} else {
					return false;
				}
			},
			pre.di);
		var base = $author$project$Domain$Types$baseOf(ev);
		var heroine = A2($elm$core$Dict$get, base.ak, state.cb);
		var finalEventOk = function () {
			if (heroine.$ === 1) {
				return true;
			} else {
				var h = heroine.a;
				return _Utils_eq(base.c, h.dm) ? (!A2($author$project$Domain$Engine$hasNegativeFlag, state, h.c)) : true;
			}
		}();
		var intelOk = function () {
			if (heroine.$ === 1) {
				return $elm$core$List$isEmpty(pre.dH);
			} else {
				var h = heroine.a;
				return A2(
					$elm$core$List$all,
					function (id) {
						return A2($elm$core$Set$member, id, h.cX);
					},
					pre.dH);
			}
		}();
		var trustOk = function () {
			var _v0 = _Utils_Tuple2(heroine, pre.dy);
			if ((!_v0.a.$) && (!_v0.b.$)) {
				var h = _v0.a.a;
				var minTrust = _v0.b.a;
				return _Utils_cmp(h.dR, minTrust) > -1;
			} else {
				return true;
			}
		}();
		var hiddenOk = base.dq ? A2(
			$elm$core$List$any,
			function (f) {
				return A2($elm$core$Set$member, f, state.dF.dn);
			},
			pre.cD) : true;
		var actionCountsOk = A2(
			$elm$core$List$all,
			function (req) {
				return _Utils_cmp(
					A2(
						$elm$core$Maybe$withDefault,
						0,
						A2(
							$elm$core$Dict$get,
							A2($author$project$Domain$Types$actionCountKey, req.dw, req.aq),
							state.c3)),
					req.ck) > -1;
			},
			pre.dG);
		return hiddenOk && (finalEventOk && (trustOk && (intelOk && (statsOk && (itemsOk && (flagsOk && (eventsOk && (actionCountsOk && windowOk))))))));
	});
var $author$project$Domain$Engine$reEvaluateEventUnlocks = function (state) {
	return _Utils_update(
		state,
		{
			aj: A2(
				$elm$core$Dict$map,
				F2(
					function (_v0, ev) {
						return ((!$author$project$Domain$Types$statusOf(ev)) && A2($author$project$Domain$Engine$evaluatePrerequisites, state, ev)) ? A2($author$project$Domain$Types$withStatus, 1, ev) : ev;
					}),
				state.aj)
		});
};
var $author$project$Domain$Engine$nextSeed = function (seed) {
	return A2($elm$core$Basics$modBy, 2147483647, seed * 48271);
};
var $author$project$Domain$Engine$rollDailyWeatherAndRainChance = F2(
	function (clock, seed) {
		var s1 = $author$project$Domain$Engine$nextSeed(seed);
		var s2 = $author$project$Domain$Engine$nextSeed(s1);
		var weather = function () {
			if (A2($elm$core$Basics$modBy, 7, clock.ax) === 3) {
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
				{bi: eveningRainChance, aN: weather}),
			s2);
	});
var $author$project$Domain$Engine$totalStats = function (stats) {
	return (stats.bk + stats.bt) + stats.bf;
};
var $author$project$Domain$Engine$unlockFocusSlots = function (state) {
	var score = $author$project$Domain$Engine$totalStats(state.dF.ao);
	var focus = state.b7;
	var needSecond = (focus.bo < 2) && ((state.at.ax >= 9) || (score >= 20));
	var withSecond = needSecond ? _Utils_update(
		focus,
		{
			bo: 2,
			bA: _Utils_ap(
				focus.bA,
				_List_fromArray(
					[
						{aT: 0, ak: $elm$core$Maybe$Nothing, bz: 1}
					]))
		}) : focus;
	var needThird = (withSecond.bo < 3) && ((state.at.ax >= 15) || (score >= 35));
	var withThird = needThird ? _Utils_update(
		withSecond,
		{
			bo: 3,
			bA: _Utils_ap(
				withSecond.bA,
				_List_fromArray(
					[
						{aT: 0, ak: $elm$core$Maybe$Nothing, bz: 2}
					]))
		}) : withSecond;
	return _Utils_update(
		state,
		{b7: withThird});
};
var $author$project$Domain$Engine$advanceTimeSlot = function (state) {
	var clock = state.at;
	if (_Utils_eq(clock.ax, clock.aC) && (clock.aH === 3)) {
		return _Utils_Tuple2(
			_Utils_update(
				state,
				{
					dg: $elm$core$Maybe$Just(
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
						aT: A2($elm$core$Basics$max, 0, s.aT - 1)
					});
			},
			state.b7.bA);
		var prevSlot = clock.aH;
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
		var focus = state.b7;
		var crossedDay = prevSlot === 3;
		var dailySupplyUses = crossedDay ? $elm$core$Dict$empty : state.b0;
		var player = function () {
			if (crossedDay) {
				var p = state.dF;
				return _Utils_update(
					p,
					{
						an: A3($author$project$Domain$Engine$clamp, 0, p.aD, p.an + 65)
					});
			} else {
				return state.dF;
			}
		}();
		var _v0 = function () {
			if (crossedDay) {
				var nextDay = clock.ax + 1;
				var baseClock = _Utils_update(
					clock,
					{
						ax: nextDay,
						bl: $author$project$Domain$Engine$checkIsHoliday(nextDay),
						aH: 0
					});
				return A2($author$project$Domain$Engine$rollDailyWeatherAndRainChance, baseClock, state.cH);
			} else {
				return _Utils_Tuple2(
					_Utils_update(
						clock,
						{aH: nextSlot}),
					state.cH);
			}
		}();
		var newClock = _v0.a;
		var newSeed = _v0.b;
		var s1 = _Utils_update(
			state,
			{
				at: newClock,
				b0: dailySupplyUses,
				b7: _Utils_update(
					focus,
					{bA: slots}),
				dF: player,
				cH: newSeed
			});
		var s2 = $author$project$Domain$Engine$expirePassiveEvents(s1);
		var s3 = $author$project$Domain$Engine$unlockFocusSlots(s2);
		return _Utils_Tuple2(
			$author$project$Domain$Engine$reEvaluateEventUnlocks(s3),
			0);
	}
};
var $author$project$Domain$Engine$applyStatRewards = F3(
	function (current, reward, boosted) {
		var factor = boosted ? 2 : 1;
		return {bf: current.bf + (reward.bf * factor), bk: current.bk + (reward.bk * factor), bt: current.bt + (reward.bt * factor)};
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
				var _v1 = A2($elm$core$Dict$get, first, state.cf);
				if (_v1.$ === 1) {
					var $temp$state = state,
						$temp$candidates = rest;
					state = $temp$state;
					candidates = $temp$candidates;
					continue grantFirstNewIntel;
				} else {
					var intel = _v1.a;
					var _v2 = A2($elm$core$Dict$get, intel.ak, state.cb);
					if (_v2.$ === 1) {
						var $temp$state = state,
							$temp$candidates = rest;
						state = $temp$state;
						candidates = $temp$candidates;
						continue grantFirstNewIntel;
					} else {
						var heroine = _v2.a;
						if (A2($elm$core$Set$member, first, heroine.cX)) {
							var $temp$state = state,
								$temp$candidates = rest;
							state = $temp$state;
							candidates = $temp$candidates;
							continue grantFirstNewIntel;
						} else {
							var updatedHeroines = A3(
								$elm$core$Dict$insert,
								intel.ak,
								_Utils_update(
									heroine,
									{
										cX: A2($elm$core$Set$insert, first, heroine.cX)
									}),
								state.cb);
							return _Utils_Tuple2(
								_Utils_update(
									state,
									{cb: updatedHeroines}),
								$elm$core$Maybe$Just(intel.a9));
						}
					}
				}
			}
		}
	});
var $author$project$Domain$Engine$executeMapAction = F3(
	function (state, locationId, actionId) {
		var _v0 = A2($elm$core$Dict$get, locationId, state.dx);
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
						return _Utils_eq(a.c, actionId);
					},
					location.bL));
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '無效的行動', b: 6}));
			} else {
				var action = _v1.a;
				var player = state.dF;
				if ((action.T < 0) && (_Utils_cmp(player.an, -action.T) < 0)) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{
								a: '體力不足，需要 ' + ($elm$core$String$fromInt(-action.T) + ' 點體力'),
								b: 0
							}));
				} else {
					var countKey = A2($author$project$Domain$Types$actionCountKey, locationId, actionId);
					var boosted = A2($elm$core$Set$member, 'FLAG_GEAR_BOOST', player.dn);
					var updatedPlayer = _Utils_update(
						player,
						{
							a1: A2($elm$core$Basics$max, 0, player.a1 + action.bq),
							an: A3($author$project$Domain$Engine$clamp, 0, player.aD, player.an + action.T),
							ao: A3($author$project$Domain$Engine$applyStatRewards, player.ao, action.bD, boosted)
						});
					var _v2 = A2(
						$author$project$Domain$Engine$grantFirstNewIntel,
						_Utils_update(
							state,
							{dF: updatedPlayer}),
						action.bj);
					var withIntel = _v2.a;
					var intelSummary = _v2.b;
					var toast = function () {
						if (!intelSummary.$) {
							var summary = intelSummary.a;
							return '取得情報：' + summary;
						} else {
							return action.aA + '完成';
						}
					}();
					var withCount = _Utils_update(
						withIntel,
						{
							c3: A3(
								$elm$core$Dict$insert,
								countKey,
								A2(
									$elm$core$Maybe$withDefault,
									0,
									A2($elm$core$Dict$get, countKey, withIntel.c3)) + 1,
								withIntel.c3)
						});
					var _v3 = (action.bh === 1) ? $author$project$Domain$Engine$advanceTimeSlot(withCount) : _Utils_Tuple2(withCount, 0);
					var s1 = _v3.a;
					var nextScreen = _v3.b;
					return _Utils_Tuple2(
						s1,
						$author$project$Domain$Types$ActionSuccess(
							{
								h: nextScreen,
								p: $elm$core$Maybe$Just(toast)
							}));
				}
			}
		}
	});
var $author$project$Domain$Types$EnterDialogue = 1;
var $author$project$Domain$Engine$nodeIdOf = function (node) {
	switch (node.$) {
		case 0:
			var r = node.a;
			return r.c;
		case 1:
			var r = node.a;
			return r.c;
		default:
			var r = node.a;
			return r.c;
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
				$author$project$Domain$Types$baseOf(ev).dM));
	});
var $author$project$Domain$Engine$consumeItem = F2(
	function (itemId, inv) {
		return A3($author$project$Domain$Engine$addItem, itemId, -1, inv);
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
								dR: A2($elm$core$Basics$max, 0, h.dR + effects.cU),
								cX: A3($elm$core$List$foldl, $elm$core$Set$insert, h.cX, effects.bj)
							});
					},
					maybeHeroine);
			},
			state.cb);
		var player = state.dF;
		var updatedPlayer = _Utils_update(
			player,
			{
				dn: function (s) {
					return A3($elm$core$List$foldl, $elm$core$Set$remove, s, effects.da);
				}(
					A3($elm$core$List$foldl, $elm$core$Set$insert, player.dn, effects.$7)),
				cg: A3($elm$core$List$foldl, $author$project$Domain$Engine$consumeItem, player.cg, effects.bZ),
				an: A3($author$project$Domain$Engine$clamp, 0, player.aD, player.an + effects.T)
			});
		var updatedStats = {bf: player.ao.bf + effects.bD.bf, bk: player.ao.bk + effects.bD.bk, bt: player.ao.bt + effects.bD.bt};
		return _Utils_update(
			state,
			{
				cb: updatedHeroines,
				dF: _Utils_update(
					updatedPlayer,
					{ao: updatedStats})
			});
	});
var $author$project$Domain$Types$emptySettlement = function (title) {
	return {bg: _List_Nil, ai: title, bx: _List_Nil, T: 0, cU: 0, bH: _List_Nil};
};
var $author$project$Domain$Types$heroineIdOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).ak;
};
var $author$project$Domain$Engine$applyEffectsAndRecordBuffer = F3(
	function (state, ev, effects) {
		var _v0 = state.c4;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				A3(
					$author$project$Domain$Engine$applyEffects,
					state,
					$author$project$Domain$Types$heroineIdOf(ev),
					effects),
				$author$project$Domain$Types$emptySettlement(
					$author$project$Domain$Types$baseOf(ev).bG));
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
					var _v1 = A2($elm$core$Dict$get, id, updatedState.cf);
					if (!_v1.$) {
						var intel = _v1.a;
						return $elm$core$Maybe$Just(intel.a9);
					} else {
						return $elm$core$Maybe$Nothing;
					}
				},
				effects.bj);
			var buffer = session.a6;
			var updatedBuffer = _Utils_update(
				buffer,
				{
					bg: _Utils_ap(buffer.bg, effects.bZ),
					T: buffer.T + effects.T,
					cU: buffer.cU + effects.cU,
					bH: _Utils_ap(buffer.bH, newIntelSummaries)
				});
			return _Utils_Tuple2(
				_Utils_update(
					updatedState,
					{
						c4: $elm$core$Maybe$Just(
							_Utils_update(
								session,
								{a6: updatedBuffer}))
					}),
				updatedBuffer);
		}
	});
var $author$project$Domain$Types$ShowSettlement = 2;
var $author$project$Domain$Types$eventIdOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).c;
};
var $author$project$Domain$Engine$finishEvent = F2(
	function (state, ev) {
		var _v0 = state.c4;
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
				state.aj);
			var buffer = session.a6;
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
												$author$project$Domain$Types$baseOf(target).bG
											]))) : _Utils_Tuple2(eventsDict, titles);
							} else {
								return _Utils_Tuple2(eventsDict, titles);
							}
						});
					return A3(
						$elm$core$List$foldl,
						step,
						_Utils_Tuple2(updatedEvents, _List_Nil),
						p.cG);
				} else {
					return _Utils_Tuple2(updatedEvents, _List_Nil);
				}
			}();
			var finalEvents = _v1.a;
			var revokedTitles = _v1.b;
			var finalBuffer = _Utils_update(
				buffer,
				{bx: revokedTitles});
			var s1 = _Utils_update(
				state,
				{
					c4: $elm$core$Maybe$Nothing,
					aj: finalEvents,
					dv: $elm$core$Maybe$Just(finalBuffer)
				});
			var _v5 = $author$project$Domain$Engine$advanceTimeSlot(s1);
			var s2 = _v5.a;
			var postTickScreen = _v5.b;
			return _Utils_Tuple2(
				s2,
				$author$project$Domain$Types$ActionSuccess(
					{
						h: (postTickScreen === 3) ? 3 : 2,
						p: $elm$core$Maybe$Nothing
					}));
		}
	});
var $author$project$Domain$Engine$resolveNextNonBranchNode = F3(
	function (state, ev, rawNext) {
		var trust = function () {
			var _v3 = A2(
				$elm$core$Dict$get,
				$author$project$Domain$Types$heroineIdOf(ev),
				state.cb);
			if (_v3.$ === 1) {
				return 0;
			} else {
				var h = _v3.a;
				return h.dR;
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
									var _v1 = b.dy;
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
										return A2($elm$core$Set$member, f, state.dF.dn);
									},
									b.cD);
								var $temp$id = (flagsOk && trustOk) ? b.dQ : b.dk,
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
			var _v1 = state.c4;
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '對話狀態遺失', b: 6}));
			} else {
				var session = _v1.a;
				var session1 = _Utils_update(
					session,
					{dc: nodeId});
				var state1 = _Utils_update(
					state,
					{
						c4: $elm$core$Maybe$Just(session1)
					});
				var _v2 = A2($author$project$Domain$Engine$findNode, ev, nodeId);
				if ((!_v2.$) && (!_v2.a.$)) {
					var lineNode = _v2.a.a;
					var _v3 = lineNode.de;
					if (_v3.$ === 1) {
						return _Utils_Tuple2(
							state1,
							$author$project$Domain$Types$ActionSuccess(
								{h: 1, p: $elm$core$Maybe$Nothing}));
					} else {
						var effects = _v3.a;
						var _v4 = A3($author$project$Domain$Engine$applyEffectsAndRecordBuffer, state1, ev, effects);
						var state2 = _v4.a;
						return _Utils_Tuple2(
							state2,
							$author$project$Domain$Types$ActionSuccess(
								{h: 1, p: $elm$core$Maybe$Nothing}));
					}
				} else {
					return _Utils_Tuple2(
						state1,
						$author$project$Domain$Types$ActionSuccess(
							{h: 1, p: $elm$core$Maybe$Nothing}));
				}
			}
		} else {
			return A2($author$project$Domain$Engine$finishEvent, state, ev);
		}
	});
var $author$project$Domain$Engine$advanceDialogue = function (state) {
	var _v0 = state.c4;
	if (_v0.$ === 1) {
		return _Utils_Tuple2(
			state,
			$author$project$Domain$Types$ActionFailure(
				{a: '目前沒有進行中的對話', b: 6}));
	} else {
		var session = _v0.a;
		var _v1 = A2($elm$core$Dict$get, session.B, state.aj);
		if (_v1.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '事件不存在', b: 6}));
		} else {
			var ev = _v1.a;
			var _v2 = A2($author$project$Domain$Engine$findNode, ev, session.dc);
			if ((!_v2.$) && (!_v2.a.$)) {
				var lineNode = _v2.a.a;
				return A3($author$project$Domain$Engine$moveToNodeOrFinish, state, ev, lineNode.dB);
			} else {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '目前並非台詞節點', b: 6}));
			}
		}
	}
};
var $author$project$Domain$Engine$advanceUntilNode = F3(
	function (state, targetNodeId, depth) {
		advanceUntilNode:
		while (true) {
			if (depth > 300) {
				return _Utils_Tuple2(state, false);
			} else {
				var _v0 = state.c4;
				if (_v0.$ === 1) {
					return _Utils_Tuple2(state, false);
				} else {
					var session = _v0.a;
					if (_Utils_eq(session.dc, targetNodeId)) {
						return _Utils_Tuple2(state, true);
					} else {
						var _v1 = A2($elm$core$Dict$get, session.B, state.aj);
						if (_v1.$ === 1) {
							return _Utils_Tuple2(state, false);
						} else {
							var ev = _v1.a;
							var _v2 = A2($author$project$Domain$Engine$findNode, ev, session.dc);
							if ((!_v2.$) && (!_v2.a.$)) {
								var _v3 = $author$project$Domain$Engine$advanceDialogue(state);
								var nextState = _v3.a;
								var result = _v3.b;
								if (!result.$) {
									var nextScreen = result.a.h;
									if (nextScreen === 1) {
										var $temp$state = nextState,
											$temp$targetNodeId = targetNodeId,
											$temp$depth = depth + 1;
										state = $temp$state;
										targetNodeId = $temp$targetNodeId;
										depth = $temp$depth;
										continue advanceUntilNode;
									} else {
										return _Utils_Tuple2(nextState, false);
									}
								} else {
									return _Utils_Tuple2(nextState, false);
								}
							} else {
								return _Utils_Tuple2(state, false);
							}
						}
					}
				}
			}
		}
	});
var $author$project$Domain$Engine$drainDialogue = F2(
	function (state, depth) {
		drainDialogue:
		while (true) {
			if (depth > 300) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '事件劇本流程異常', b: 6}));
			} else {
				var _v0 = state.c4;
				if (_v0.$ === 1) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionSuccess(
							{
								h: (!_Utils_eq(state.dg, $elm$core$Maybe$Nothing)) ? 3 : 2,
								p: $elm$core$Maybe$Nothing
							}));
				} else {
					var _v1 = $author$project$Domain$Engine$advanceDialogue(state);
					var nextState = _v1.a;
					var result = _v1.b;
					if (!result.$) {
						var nextScreen = result.a.h;
						if (nextScreen === 1) {
							var $temp$state = nextState,
								$temp$depth = depth + 1;
							state = $temp$state;
							depth = $temp$depth;
							continue drainDialogue;
						} else {
							return _Utils_Tuple2(nextState, result);
						}
					} else {
						return _Utils_Tuple2(nextState, result);
					}
				}
			}
		}
	});
var $author$project$Domain$Engine$canExecuteChoiceCondition = F2(
	function (state, condition) {
		if (condition.$ === 1) {
			return true;
		} else {
			var c = condition.a;
			var statOk = function () {
				var _v2 = c.cm;
				if (_v2.$ === 1) {
					return true;
				} else {
					var required = _v2.a;
					return A2($author$project$Domain$Engine$meetsStats, state.dF.ao, required);
				}
			}();
			var itemOk = function () {
				var _v1 = c.cE;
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
var $author$project$Domain$Engine$itemNameOf = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			itemId,
			A2($elm$core$Dict$get, itemId, state.ci));
	});
var $author$project$Domain$Engine$choiceLockReason = F2(
	function (state, condition) {
		if (condition.$ === 1) {
			return $elm$core$Maybe$Nothing;
		} else {
			var c = condition.a;
			var statReason = function () {
				var _v3 = c.cm;
				if (!_v3.$) {
					var required = _v3.a;
					return A2($author$project$Domain$Engine$meetsStats, state.dF.ao, required) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just('數值不足');
				} else {
					return $elm$core$Maybe$Nothing;
				}
			}();
			var itemReason = function () {
				var _v2 = c.cE;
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
		var _v0 = state.c4;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '目前沒有進行中的對話', b: 6}));
		} else {
			var session = _v0.a;
			var _v1 = A2($elm$core$Dict$get, session.B, state.aj);
			if (_v1.$ === 1) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '事件不存在', b: 6}));
			} else {
				var ev = _v1.a;
				var _v2 = A2($author$project$Domain$Engine$findNode, ev, session.dc);
				if ((!_v2.$) && (_v2.a.$ === 1)) {
					var choiceNode = _v2.a.a;
					var _v3 = $elm$core$List$head(
						A2($elm$core$List$drop, choiceIndex, choiceNode.c9));
					if (_v3.$ === 1) {
						return _Utils_Tuple2(
							state,
							$author$project$Domain$Types$ActionFailure(
								{a: '無效的選項', b: 6}));
					} else {
						var option = _v3.a;
						if (!A2($author$project$Domain$Engine$canExecuteChoiceCondition, state, option.aS)) {
							return _Utils_Tuple2(
								state,
								$author$project$Domain$Types$ActionFailure(
									{
										a: A2(
											$elm$core$Maybe$withDefault,
											'條件未達成',
											A2($author$project$Domain$Engine$choiceLockReason, state, option.aS)),
										b: 4
									}));
						} else {
							var stateAfterEffects = function () {
								var _v4 = option.de;
								if (_v4.$ === 1) {
									return state;
								} else {
									var effects = _v4.a;
									return A3($author$project$Domain$Engine$applyEffectsAndRecordBuffer, state, ev, effects).a;
								}
							}();
							return A3($author$project$Domain$Engine$moveToNodeOrFinish, stateAfterEffects, ev, option.dP);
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
var $author$project$Domain$Engine$replayChoices = F3(
	function (state, choices, depth) {
		replayChoices:
		while (true) {
			if (depth > 64) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '事件劇本流程異常', b: 6}));
			} else {
				if (!choices.b) {
					return A2($author$project$Domain$Engine$drainDialogue, state, 0);
				} else {
					var _v1 = choices.a;
					var nodeId = _v1.a;
					var optionIndex = _v1.b;
					var rest = choices.b;
					var _v2 = A3($author$project$Domain$Engine$advanceUntilNode, state, nodeId, 0);
					var reachedState = _v2.a;
					var reached = _v2.b;
					if (!reached) {
						return _Utils_Tuple2(
							reachedState,
							$author$project$Domain$Types$ActionFailure(
								{a: '找不到對應的選項節點：' + nodeId, b: 6}));
					} else {
						var _v3 = A2($author$project$Domain$Engine$selectChoice, reachedState, optionIndex);
						if (!_v3.b.$) {
							var nextState = _v3.a;
							var nextScreen = _v3.b.a.h;
							var _v4 = nextState.c4;
							if (_v4.$ === 1) {
								return _Utils_Tuple2(
									nextState,
									$author$project$Domain$Types$ActionSuccess(
										{h: nextScreen, p: $elm$core$Maybe$Nothing}));
							} else {
								var $temp$state = nextState,
									$temp$choices = rest,
									$temp$depth = depth + 1;
								state = $temp$state;
								choices = $temp$choices;
								depth = $temp$depth;
								continue replayChoices;
							}
						} else {
							var failure = _v3;
							return failure;
						}
					}
				}
			}
		}
	});
var $author$project$Domain$Engine$replayEventWithChoices = F2(
	function (state, choices) {
		var _v0 = state.c4;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '目前沒有進行中的對話', b: 6}));
		} else {
			return A3($author$project$Domain$Engine$replayChoices, state, choices, 0);
		}
	});
var $author$project$Main$finishEventPlayback = F2(
	function (model, result) {
		var choices = A2(
			$elm$core$List$map,
			function (choice) {
				return _Utils_Tuple2(choice.bQ, choice.cq);
			},
			result.c9);
		var _v0 = A2($author$project$Domain$Engine$replayEventWithChoices, model.bE, choices);
		var newState = _v0.a;
		var actionResult = _v0.b;
		if (!actionResult.$) {
			return A2(
				$author$project$Main$applyResult,
				_Utils_update(
					model,
					{g: $elm$core$Maybe$Nothing, y: $elm$core$Maybe$Nothing}),
				_Utils_Tuple2(newState, actionResult));
		} else {
			var message = actionResult.a.a;
			return _Utils_Tuple2(
				_Utils_update(
					model,
					{
						e: $author$project$Main$NormalMode,
						g: $elm$core$Maybe$Nothing,
						bE: $author$project$Main$clearActiveDialogue(newState),
						d: $elm$core$Maybe$Just(message)
					}),
				$elm$core$Platform$Cmd$none);
		}
	});
var $author$project$Stage$Player$Playing = {$: 0};
var $author$project$Stage$Player$Theater = 0;
var $author$project$Stage$Player$evalCondition = F2(
	function (vars, condition) {
		switch (condition.$) {
			case 0:
				var key = condition.a;
				return A2($elm$core$Dict$member, key, vars);
			case 1:
				var keys = condition.a;
				return A2(
					$elm$core$List$all,
					function (key) {
						return A2($elm$core$Dict$member, key, vars);
					},
					keys);
			case 2:
				var key = condition.a;
				var threshold = condition.b;
				return _Utils_cmp(
					A2(
						$elm$core$Maybe$withDefault,
						0,
						A2($elm$core$Dict$get, key, vars)),
					threshold) > -1;
			case 3:
				var conditions = condition.a;
				return A2(
					$elm$core$List$all,
					$author$project$Stage$Player$evalCondition(vars),
					conditions);
			default:
				return true;
		}
	});
var $author$project$Stage$Player$Completed = function (a) {
	return {$: 1, a: a};
};
var $author$project$Stage$Player$Finished = function (a) {
	return {$: 1, a: a};
};
var $author$project$Stage$Player$finish = F2(
	function (script, playback) {
		var result = {
			c9: $elm$core$List$reverse(playback.c9),
			dL: script.c,
			dN: script.bG
		};
		return _Utils_Tuple2(
			_Utils_update(
				playback,
				{
					dl: false,
					aE: $author$project$Stage$Player$Finished(result)
				}),
			_List_fromArray(
				[
					$author$project$Stage$Player$Completed(result)
				]));
	});
var $author$project$Stage$Player$firstSelectable = function (options) {
	return A2(
		$elm$core$Maybe$withDefault,
		0,
		A2(
			$elm$core$Maybe$map,
			function ($) {
				return $.aX;
			},
			$elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function ($) {
						return $.aU;
					},
					options))));
};
var $author$project$Stage$Script$beatId = function (beat) {
	switch (beat.$) {
		case 0:
			var b = beat.a;
			return b.c;
		case 1:
			var b = beat.a;
			return b.c;
		default:
			var b = beat.a;
			return b.c;
	}
};
var $elm$core$Tuple$pair = F2(
	function (a, b) {
		return _Utils_Tuple2(a, b);
	});
var $author$project$Stage$Script$findBeatIndex = F2(
	function (id, script) {
		return A2(
			$elm$core$Maybe$map,
			$elm$core$Tuple$first,
			$elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function (_v0) {
						var beat = _v0.b;
						return _Utils_eq(
							$author$project$Stage$Script$beatId(beat),
							id);
					},
					A2($elm$core$List$indexedMap, $elm$core$Tuple$pair, script.bR))));
	});
var $author$project$Stage$Player$resolveFlow = F3(
	function (script, fromIndex, flow) {
		switch (flow.$) {
			case 0:
				return (_Utils_cmp(
					fromIndex + 1,
					$elm$core$List$length(script.bR)) < 0) ? $elm$core$Maybe$Just(fromIndex + 1) : $elm$core$Maybe$Nothing;
			case 1:
				var id = flow.a;
				return A2($author$project$Stage$Script$findBeatIndex, id, script);
			default:
				return $elm$core$Maybe$Nothing;
		}
	});
var $author$project$Stage$Player$enterLoop = F4(
	function (script, index, playback, depth) {
		enterLoop:
		while (true) {
			if (depth > 32) {
				return A2($author$project$Stage$Player$finish, script, playback);
			} else {
				var _v0 = $elm$core$List$head(
					A2($elm$core$List$drop, index, script.bR));
				if (_v0.$ === 1) {
					return A2($author$project$Stage$Player$finish, script, playback);
				} else {
					switch (_v0.a.$) {
						case 2:
							var branch = _v0.a.a;
							var target = A2($author$project$Stage$Player$evalCondition, playback.bb, branch.aS) ? branch.cT : branch.b5;
							var _v1 = A3($author$project$Stage$Player$resolveFlow, script, index, target);
							if (!_v1.$) {
								var nextIndex = _v1.a;
								var $temp$script = script,
									$temp$index = nextIndex,
									$temp$playback = playback,
									$temp$depth = depth + 1;
								script = $temp$script;
								index = $temp$index;
								playback = $temp$playback;
								depth = $temp$depth;
								continue enterLoop;
							} else {
								return A2($author$project$Stage$Player$finish, script, playback);
							}
						case 1:
							var choiceBeat = _v0.a.a;
							return _Utils_Tuple2(
								_Utils_update(
									playback,
									{
										I: index,
										aF: 0,
										aa: $author$project$Stage$Player$firstSelectable(choiceBeat.cr)
									}),
								_List_Nil);
						default:
							return _Utils_Tuple2(
								_Utils_update(
									playback,
									{I: index, aF: 0}),
								_List_Nil);
					}
				}
			}
		}
	});
var $author$project$Stage$Player$enterBeat = F3(
	function (script, index, playback) {
		return A4($author$project$Stage$Player$enterLoop, script, index, playback, 0);
	});
var $author$project$Stage$Player$init = function (script) {
	var start = {c9: _List_Nil, I: 0, dl: false, aE: $author$project$Stage$Player$Playing, aF: 0, aa: 0, ab: true, ac: true, bb: script.ce, ae: 0};
	return $elm$core$List$isEmpty(script.bR) ? A2($author$project$Stage$Player$finish, script, start).a : A3($author$project$Stage$Player$enterBeat, script, 0, start).a;
};
var $author$project$Domain$Save$lastEntry = function (store) {
	var _v0 = store.a_;
	if (_v0.$ === 1) {
		return $elm$core$Maybe$Nothing;
	} else {
		var slot = _v0.a;
		return A2($author$project$Domain$Save$entryAt, slot, store);
	}
};
var $elm$browser$Browser$Navigation$load = _Browser_load;
var $author$project$Main$markLastSlot = _Platform_outgoingPort('markLastSlot', $elm$json$Json$Encode$int);
var $author$project$Main$loadEntry = F2(
	function (model, entry) {
		var state = entry.bE;
		var mode = (!_Utils_eq(state.dg, $elm$core$Maybe$Nothing)) ? $author$project$Main$EndingMode : ((!_Utils_eq(state.dv, $elm$core$Maybe$Nothing)) ? $author$project$Main$SettlementMode : $author$project$Main$NormalMode);
		return _Utils_Tuple2(
			_Utils_update(
				model,
				{
					ag: $elm$core$Maybe$Just(entry.aH),
					e: mode,
					k: $elm$core$Maybe$Nothing,
					S: 1,
					g: $elm$core$Maybe$Nothing,
					G: $elm$core$Maybe$Nothing,
					y: $elm$core$Maybe$Nothing,
					bE: state,
					l: 0,
					N: 0,
					A: $elm$core$Maybe$Nothing,
					d: $elm$core$Maybe$Just(
						'已讀取記憶槽 ' + ($elm$core$String$fromInt(entry.aH) + '。'))
				}),
			$elm$core$Platform$Cmd$batch(
				_List_fromArray(
					[
						$author$project$Main$markLastSlot(entry.aH),
						$author$project$Main$playSfx('sfx_confirm')
					])));
	});
var $author$project$Main$loadSlots = _Platform_outgoingPort(
	'loadSlots',
	function ($) {
		return $elm$json$Json$Encode$null;
	});
var $author$project$Domain$Data$initialStateFromData = function (data) {
	return {
		c3: $elm$core$Dict$empty,
		c4: $elm$core$Maybe$Nothing,
		at: data.at,
		b$: data.b$,
		b0: $elm$core$Dict$empty,
		dg: $elm$core$Maybe$Nothing,
		aj: $elm$core$Dict$fromList(
			A2(
				$elm$core$List$map,
				function (e) {
					return _Utils_Tuple2(
						$author$project$Domain$Types$eventIdOf(e),
						e);
				},
				data.aj)),
		b7: data.b7,
		cb: $elm$core$Dict$fromList(
			A2(
				$elm$core$List$map,
				function (h) {
					return _Utils_Tuple2(h.c, h);
				},
				data.cb)),
		cf: $elm$core$Dict$fromList(
			A2(
				$elm$core$List$map,
				function (i) {
					return _Utils_Tuple2(i.c, i);
				},
				data.cf)),
		ci: data.ci,
		dv: $elm$core$Maybe$Nothing,
		dx: $elm$core$Dict$fromList(
			A2(
				$elm$core$List$map,
				function (l) {
					return _Utils_Tuple2(l.c, l);
				},
				data.dx)),
		dF: data.dF,
		cH: data.cH
	};
};
var $author$project$Domain$Engine$newGame = function (gameData) {
	var base = $author$project$Domain$Data$initialStateFromData(gameData);
	var _v0 = A2($author$project$Domain$Engine$rollDailyWeatherAndRainChance, base.at, base.cH);
	var clock = _v0.a;
	var seed = _v0.b;
	return $author$project$Domain$Engine$reEvaluateEventUnlocks(
		_Utils_update(
			base,
			{at: clock, cH: seed}));
};
var $author$project$Main$EventPlayback = function (a) {
	return {$: 1, a: a};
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
var $elm$core$List$member = F2(
	function (x, xs) {
		return A2(
			$elm$core$List$any,
			function (a) {
				return _Utils_eq(a, x);
			},
			xs);
	});
var $author$project$Domain$Engine$heroineAtLocation = F2(
	function (state, locationId) {
		var clock = state.at;
		var matches = function (rule) {
			return _Utils_eq(rule.dw, locationId) && (_Utils_eq(rule.bl, clock.bl) && (_Utils_eq(rule.aH, clock.aH) && ($elm$core$List$isEmpty(rule.aP) || A2($elm$core$List$member, clock.aN, rule.aP))));
		};
		return A2(
			$elm$core$List$filter,
			function (h) {
				return A2($elm$core$List$any, matches, h.dK);
			},
			$elm$core$Dict$values(state.cb));
	});
var $author$project$Contract$StageAdapter$currentLocationOfHeroine = F2(
	function (state, heroineId) {
		return A2(
			$elm$core$Maybe$map,
			function ($) {
				return $.c;
			},
			$elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function (location) {
						return A2(
							$elm$core$List$any,
							function (heroine) {
								return _Utils_eq(heroine.c, heroineId);
							},
							A2($author$project$Domain$Engine$heroineAtLocation, state, location.c));
					},
					$elm$core$Dict$values(state.dx))));
	});
var $author$project$Domain$ImageManifest$eventUrl = F2(
	function (manifest, eventId) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Domain$ImageManifest$assetUrl,
			A2($elm$core$Dict$get, eventId, manifest.aj));
	});
var $author$project$Contract$StageAdapter$backdropFor = F3(
	function (images, state, ev) {
		var _v0 = A2(
			$author$project$Domain$ImageManifest$eventUrl,
			images,
			$author$project$Domain$Types$eventIdOf(ev));
		if (!_v0.$) {
			var url = _v0.a;
			return $elm$core$Maybe$Just(url);
		} else {
			var locationId = function () {
				if (!ev.$) {
					var passive = ev.a;
					return $elm$core$Maybe$Just(passive.dw);
				} else {
					return A2(
						$author$project$Contract$StageAdapter$currentLocationOfHeroine,
						state,
						$author$project$Domain$Types$heroineIdOf(ev));
				}
			}();
			return A2(
				$elm$core$Maybe$andThen,
				$author$project$Domain$ImageManifest$sceneUrl(images),
				locationId);
		}
	});
var $author$project$Domain$Engine$displayName = F2(
	function (state, heroine) {
		var hasIntel = function (id) {
			return A2($elm$core$Set$member, id, heroine.cX);
		};
		var _v0 = heroine.dz;
		if (_v0.$ === 1) {
			return heroine.co;
		} else {
			var nameIntelId = _v0.a;
			if (hasIntel(nameIntelId)) {
				return heroine.co;
			} else {
				var _v1 = heroine.c6;
				if (!_v1.$) {
					var aliasIntelId = _v1.a;
					return hasIntel(aliasIntelId) ? heroine.c5 : '???';
				} else {
					return '???';
				}
			}
		}
	});
var $author$project$Contract$StageAdapter$flagVar = function (flagId) {
	return 'flag:' + flagId;
};
var $author$project$Contract$StageAdapter$trustVar = function (heroineId) {
	return 'trust:' + heroineId;
};
var $author$project$Contract$StageAdapter$initialVarsFromState = function (state) {
	var trustVars = A2(
		$elm$core$List$map,
		function (_v0) {
			var heroineId = _v0.a;
			var heroine = _v0.b;
			return _Utils_Tuple2(
				$author$project$Contract$StageAdapter$trustVar(heroineId),
				heroine.dR);
		},
		$elm$core$Dict$toList(state.cb));
	var flagVars = A2(
		$elm$core$List$map,
		function (flagId) {
			return _Utils_Tuple2(
				$author$project$Contract$StageAdapter$flagVar(flagId),
				1);
		},
		$elm$core$Set$toList(state.dF.dn));
	return $elm$core$Dict$fromList(
		_Utils_ap(flagVars, trustVars));
};
var $elm$core$String$replace = F3(
	function (before, after, string) {
		return A2(
			$elm$core$String$join,
			after,
			A2($elm$core$String$split, before, string));
	});
var $author$project$Domain$Engine$resolveText = F2(
	function (state, text) {
		return A3(
			$elm$core$List$foldl,
			F2(
				function (_v0, acc) {
					var heroineId = _v0.a;
					var heroine = _v0.b;
					return A3(
						$elm$core$String$replace,
						'{' + (heroineId + '}'),
						A2($author$project$Domain$Engine$displayName, state, heroine),
						acc);
				}),
			text,
			$elm$core$Dict$toList(state.cb));
	});
var $author$project$Stage$Script$AllOf = function (a) {
	return {$: 3, a: a};
};
var $author$project$Stage$Script$AllVars = function (a) {
	return {$: 1, a: a};
};
var $author$project$Stage$Script$AlwaysTrue = {$: 4};
var $author$project$Stage$Script$VarAtLeast = F2(
	function (a, b) {
		return {$: 2, a: a, b: b};
	});
var $author$project$Contract$StageAdapter$branchCondition = F2(
	function (heroineId, branch) {
		var trustConditions = function () {
			var _v1 = branch.dy;
			if (!_v1.$) {
				var minTrust = _v1.a;
				return _List_fromArray(
					[
						A2(
						$author$project$Stage$Script$VarAtLeast,
						$author$project$Contract$StageAdapter$trustVar(heroineId),
						minTrust)
					]);
			} else {
				return _List_Nil;
			}
		}();
		var flagConditions = $elm$core$List$isEmpty(branch.cD) ? _List_Nil : _List_fromArray(
			[
				$author$project$Stage$Script$AllVars(
				A2($elm$core$List$map, $author$project$Contract$StageAdapter$flagVar, branch.cD))
			]);
		var _v0 = _Utils_ap(flagConditions, trustConditions);
		if (!_v0.b) {
			return $author$project$Stage$Script$AlwaysTrue;
		} else {
			if (!_v0.b.b) {
				var single = _v0.a;
				return single;
			} else {
				var many = _v0;
				return $author$project$Stage$Script$AllOf(many);
			}
		}
	});
var $author$project$Stage$Script$AddVar = F2(
	function (a, b) {
		return {$: 2, a: a, b: b};
	});
var $author$project$Stage$Script$ClearVar = function (a) {
	return {$: 1, a: a};
};
var $author$project$Contract$StageAdapter$effectsToVarOps = F2(
	function (heroineId, effects) {
		return _Utils_ap(
			A2(
				$elm$core$List$map,
				function (flagId) {
					return $author$project$Stage$Script$SetVar(
						$author$project$Contract$StageAdapter$flagVar(flagId));
				},
				effects.$7),
			_Utils_ap(
				A2(
					$elm$core$List$map,
					function (flagId) {
						return $author$project$Stage$Script$ClearVar(
							$author$project$Contract$StageAdapter$flagVar(flagId));
					},
					effects.da),
				(!(!effects.cU)) ? _List_fromArray(
					[
						A2(
						$author$project$Stage$Script$AddVar,
						$author$project$Contract$StageAdapter$trustVar(heroineId),
						effects.cU)
					]) : _List_Nil));
	});
var $author$project$Contract$StageAdapter$flowOf = function (maybeNodeId) {
	if (!maybeNodeId.$) {
		var nodeId = maybeNodeId.a;
		return $author$project$Stage$Script$Goto(nodeId);
	} else {
		return $author$project$Stage$Script$FlowEnd;
	}
};
var $author$project$Stage$Script$Nod = 3;
var $author$project$Contract$StageAdapter$expressionMotion = function (expression) {
	switch (expression) {
		case '微笑':
			return $elm$core$Maybe$Just(2);
		case '開心':
			return $elm$core$Maybe$Just(0);
		case '高興':
			return $elm$core$Maybe$Just(0);
		case '生氣':
			return $elm$core$Maybe$Just(0);
		case '憤怒':
			return $elm$core$Maybe$Just(0);
		case '驚訝':
			return $elm$core$Maybe$Just(5);
		case '吃驚':
			return $elm$core$Maybe$Just(5);
		case '害羞':
			return $elm$core$Maybe$Just(1);
		case '緊張':
			return $elm$core$Maybe$Just(1);
		case '難過':
			return $elm$core$Maybe$Just(4);
		case '失落':
			return $elm$core$Maybe$Just(4);
		case '沮喪':
			return $elm$core$Maybe$Just(4);
		case '認真':
			return $elm$core$Maybe$Just(6);
		case '堅定':
			return $elm$core$Maybe$Just(6);
		case '點頭':
			return $elm$core$Maybe$Just(3);
		case '得意':
			return $elm$core$Maybe$Just(7);
		case '感動':
			return $elm$core$Maybe$Just(2);
		case '溫柔':
			return $elm$core$Maybe$Just(2);
		case '釋然':
			return $elm$core$Maybe$Just(2);
		case '不好意思':
			return $elm$core$Maybe$Just(1);
		case '擔心':
			return $elm$core$Maybe$Just(1);
		case '慌張':
			return $elm$core$Maybe$Just(1);
		case '俏皮':
			return $elm$core$Maybe$Just(7);
		case '無奈':
			return $elm$core$Maybe$Just(4);
		case '好奇':
			return $elm$core$Maybe$Just(6);
		default:
			return $elm$core$Maybe$Nothing;
	}
};
var $author$project$Contract$StageAdapter$motionsFor = F2(
	function (speaker, maybeExpression) {
		var _v0 = _Utils_Tuple2(speaker, maybeExpression);
		if ((_v0.a.$ === 3) && (!_v0.b.$)) {
			var id = _v0.a.a;
			var expression = _v0.b.a;
			var _v1 = $author$project$Contract$StageAdapter$expressionMotion(expression);
			if (!_v1.$) {
				var motion = _v1.a;
				return _List_fromArray(
					[
						{H: id, L: motion}
					]);
			} else {
				return _List_Nil;
			}
		} else {
			return _List_Nil;
		}
	});
var $author$project$Stage$Script$InnerThought = {$: 2};
var $author$project$Stage$Script$Player = {$: 1};
var $author$project$Contract$StageAdapter$toStageSpeaker = function (speaker) {
	switch (speaker.$) {
		case 0:
			return $author$project$Stage$Script$Narrator;
		case 1:
			return $author$project$Stage$Script$Player;
		case 2:
			return $author$project$Stage$Script$InnerThought;
		default:
			var id = speaker.a;
			return $author$project$Stage$Script$Character(id);
	}
};
var $author$project$Contract$StageAdapter$toBeat = F3(
	function (state, heroineId, node) {
		switch (node.$) {
			case 0:
				var line = node.a;
				return $author$project$Stage$Script$LineBeat(
					{
						u: line.u,
						c: line.c,
						C: A2($author$project$Contract$StageAdapter$motionsFor, line.v, line.u),
						q: $author$project$Contract$StageAdapter$flowOf(line.dB),
						x: line.x,
						v: $author$project$Contract$StageAdapter$toStageSpeaker(line.v),
						z: A2($author$project$Domain$Engine$resolveText, state, line.z)
					});
			case 1:
				var choice = node.a;
				return $author$project$Stage$Script$ChoiceBeat(
					{
						c: choice.c,
						cr: A2(
							$elm$core$List$indexedMap,
							F2(
								function (index, option) {
									return {
										aU: A2($author$project$Domain$Engine$canExecuteChoiceCondition, state, option.aS),
										aX: index,
										aA: A2($author$project$Domain$Engine$resolveText, state, option.aA),
										a0: A2($author$project$Domain$Engine$choiceLockReason, state, option.aS),
										q: $author$project$Contract$StageAdapter$flowOf(option.dP),
										bb: A2(
											$elm$core$Maybe$withDefault,
											_List_Nil,
											A2(
												$elm$core$Maybe$map,
												$author$project$Contract$StageAdapter$effectsToVarOps(heroineId),
												option.de))
									};
								}),
							choice.c9),
						cy: $elm$core$Maybe$Nothing
					});
			default:
				var branch = node.a;
				return $author$project$Stage$Script$BranchBeat(
					{
						aS: A2($author$project$Contract$StageAdapter$branchCondition, heroineId, branch),
						b5: $author$project$Contract$StageAdapter$flowOf(
							$elm$core$Maybe$Just(branch.dk)),
						c: branch.c,
						cT: $author$project$Contract$StageAdapter$flowOf(
							$elm$core$Maybe$Just(branch.dQ))
					});
		}
	});
var $author$project$Contract$StageAdapter$scriptFromEvent = F3(
	function (images, state, ev) {
		var base = $author$project$Domain$Types$baseOf(ev);
		var beats = A2(
			$elm$core$List$map,
			A2($author$project$Contract$StageAdapter$toBeat, state, base.ak),
			base.dM);
		var heroine = A2($elm$core$Dict$get, base.ak, state.cb);
		var cast = _List_fromArray(
			[
				{
				bN: A2($author$project$Domain$ImageManifest$avatarUrl, images, base.ak),
				c: base.ak,
				co: A2(
					$elm$core$Maybe$withDefault,
					base.ak,
					A2(
						$elm$core$Maybe$map,
						$author$project$Domain$Engine$displayName(state),
						heroine)),
				cN: A2($author$project$Domain$ImageManifest$standUrl, images, base.ak)
			}
			]);
		return {
			bO: A3($author$project$Contract$StageAdapter$backdropFor, images, state, ev),
			bR: beats,
			bV: cast,
			c: base.c,
			ce: $author$project$Contract$StageAdapter$initialVarsFromState(state),
			bG: A2($author$project$Domain$Engine$resolveText, state, base.bG)
		};
	});
var $author$project$Main$openEventStage = F2(
	function (model, eventId) {
		var _v0 = A2($elm$core$Dict$get, eventId, model.bE.aj);
		if (_v0.$ === 1) {
			return model;
		} else {
			var ev = _v0.a;
			var script = A3($author$project$Contract$StageAdapter$scriptFromEvent, model.n, model.bE, ev);
			return _Utils_update(
				model,
				{
					g: $elm$core$Maybe$Just(
						{
							M: $author$project$Stage$Player$init(script),
							Y: $author$project$Main$EventPlayback(eventId),
							_: script
						})
				});
		}
	});
var $author$project$Stage$Player$currentBeat = F2(
	function (script, playback) {
		return $elm$core$List$head(
			A2($elm$core$List$drop, playback.I, script.bR));
	});
var $author$project$Main$playbackSfx = F4(
	function (script, before, after, subMsg) {
		var typing = ((_Utils_cmp(after.aF, before.aF) > 0) && (!A2($elm$core$Basics$modBy, 4, after.aF))) ? _List_fromArray(
			['sfx_typewriter_key']) : _List_Nil;
		var lineFinished = function () {
			var _v2 = A2($author$project$Stage$Player$currentBeat, script, after);
			if ((!_v2.$) && (!_v2.a.$)) {
				var line = _v2.a.a;
				var total = $elm$core$String$length(line.z);
				return ((total > 0) && ((_Utils_cmp(before.aF, total) < 0) && _Utils_eq(after.aF, total))) ? _List_fromArray(
					['sfx_typewriter_bell']) : _List_Nil;
			} else {
				return _List_Nil;
			}
		}();
		var control = function () {
			_v0$3:
			while (true) {
				switch (subMsg.$) {
					case 5:
						return _List_fromArray(
							['sfx_confirm']);
					case 2:
						if (subMsg.a === 1) {
							var _v1 = subMsg.a;
							return _List_fromArray(
								['sfx_confirm']);
						} else {
							break _v0$3;
						}
					case 4:
						return _List_fromArray(
							['sfx_click']);
					default:
						break _v0$3;
				}
			}
			return _List_Nil;
		}();
		return $elm$core$Platform$Cmd$batch(
			A2(
				$elm$core$List$map,
				$author$project$Main$playSfx,
				_Utils_ap(
					typing,
					_Utils_ap(lineFinished, control))));
	});
var $elm$browser$Browser$Navigation$pushUrl = _Browser_pushUrl;
var $author$project$Main$setMuted = _Platform_outgoingPort('setMuted', $elm$json$Json$Encode$bool);
var $author$project$Domain$Engine$pendingRevokes = F2(
	function (state, ev) {
		if (!ev.$) {
			var p = ev.a;
			return A2(
				$elm$core$List$filterMap,
				function (id) {
					var _v1 = A2($elm$core$Dict$get, id, state.aj);
					if (!_v1.$) {
						var target = _v1.a;
						return ((!$author$project$Domain$Types$statusOf(target)) || ($author$project$Domain$Types$statusOf(target) === 1)) ? $elm$core$Maybe$Just(target) : $elm$core$Maybe$Nothing;
					} else {
						return $elm$core$Maybe$Nothing;
					}
				},
				p.cG);
		} else {
			return _List_Nil;
		}
	});
var $author$project$Domain$Engine$startEvent = F3(
	function (state, eventId, confirmRevokeWarning) {
		var _v0 = A2($elm$core$Dict$get, eventId, state.aj);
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
							var tw = p.ad;
							var weatherOk = $elm$core$List$isEmpty(tw.aP) || A2($elm$core$List$member, state.at.aN, tw.aP);
							var slotOk = A2($elm$core$List$member, state.at.aH, tw.aO);
							var locationOk = _Utils_eq(p.dw, state.b$);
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
											return $.bG;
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
									$author$project$Domain$Types$baseOf(ev).dh));
							if (_v1.$ === 1) {
								return _Utils_Tuple2(
									state,
									$author$project$Domain$Types$ActionFailure(
										{a: '事件對話節點異常', b: 6}));
							} else {
								var startNodeId = _v1.a;
								var session = {
									dc: startNodeId,
									B: eventId,
									a6: $author$project$Domain$Types$emptySettlement(
										$author$project$Domain$Types$baseOf(ev).bG)
								};
								var startedState = _Utils_update(
									state,
									{
										c4: $elm$core$Maybe$Just(session)
									});
								var _v2 = A2($author$project$Domain$Engine$findNode, ev, startNodeId);
								if ((!_v2.$) && (!_v2.a.$)) {
									var lineNode = _v2.a.a;
									var _v3 = lineNode.de;
									if (_v3.$ === 1) {
										return _Utils_Tuple2(
											startedState,
											$author$project$Domain$Types$ActionSuccess(
												{h: 1, p: $elm$core$Maybe$Nothing}));
									} else {
										var effects = _v3.a;
										return _Utils_Tuple2(
											A3($author$project$Domain$Engine$applyEffectsAndRecordBuffer, startedState, ev, effects).a,
											$author$project$Domain$Types$ActionSuccess(
												{h: 1, p: $elm$core$Maybe$Nothing}));
									}
								} else {
									return _Utils_Tuple2(
										startedState,
										$author$project$Domain$Types$ActionSuccess(
											{h: 1, p: $elm$core$Maybe$Nothing}));
								}
							}
						}
					}
				}
			}
		}
	});
var $author$project$Domain$Types$CooldownActive = 3;
var $author$project$Domain$Engine$isHeroineUnlocked = F2(
	function (state, heroineId) {
		var _v0 = A2($elm$core$Dict$get, heroineId, state.cb);
		if (_v0.$ === 1) {
			return false;
		} else {
			var heroine = _v0.a;
			var _v1 = A2($elm$core$Dict$get, heroine.ds, state.aj);
			if (!_v1.$) {
				var ev = _v1.a;
				return $author$project$Domain$Types$statusOf(ev) === 2;
			} else {
				return false;
			}
		}
	});
var $author$project$Domain$Engine$switchFocus = F3(
	function (state, slotIndex, targetHeroineId) {
		var slot = $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (s) {
					return _Utils_eq(s.bz, slotIndex);
				},
				state.b7.bA));
		if ((slotIndex < 0) || ((_Utils_cmp(slotIndex, state.b7.bo) > -1) || _Utils_eq(slot, $elm$core$Maybe$Nothing))) {
			return _Utils_Tuple2(
				state,
				$author$project$Domain$Types$ActionFailure(
					{a: '無效的傾心欄位', b: 4}));
		} else {
			if (!A2($elm$core$Dict$member, targetHeroineId, state.cb)) {
				return _Utils_Tuple2(
					state,
					$author$project$Domain$Types$ActionFailure(
						{a: '無效的傾心對象', b: 4}));
			} else {
				if (!A2($author$project$Domain$Engine$isHeroineUnlocked, state, targetHeroineId)) {
					return _Utils_Tuple2(
						state,
						$author$project$Domain$Types$ActionFailure(
							{a: '該角色尚未解鎖（需完成其第一個事件）', b: 4}));
				} else {
					if (_Utils_eq(
						A2(
							$elm$core$Maybe$withDefault,
							$elm$core$Maybe$Nothing,
							A2(
								$elm$core$Maybe$map,
								function ($) {
									return $.ak;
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
									return $.aT;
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
														return $.aT;
													},
													slot))) + ' 格時間'),
										b: 3
									}));
						} else {
							var updatedSlots = A2(
								$elm$core$List$map,
								function (s) {
									return _Utils_eq(s.bz, slotIndex) ? _Utils_update(
										s,
										{
											aT: 6,
											ak: $elm$core$Maybe$Just(targetHeroineId)
										}) : s;
								},
								state.b7.bA);
							var heroineName = function () {
								var _v0 = A2($elm$core$Dict$get, targetHeroineId, state.cb);
								if (!_v0.$) {
									var h = _v0.a;
									return A2($author$project$Domain$Engine$displayName, state, h);
								} else {
									return targetHeroineId;
								}
							}();
							var focus = state.b7;
							return _Utils_Tuple2(
								_Utils_update(
									state,
									{
										b7: _Utils_update(
											focus,
											{bA: updatedSlots})
									}),
								$author$project$Domain$Types$ActionSuccess(
									{
										h: 0,
										p: $elm$core$Maybe$Just('已切換傾心至「' + (heroineName + '」，冷卻 6 格'))
									}));
						}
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
		var _v0 = url.cz;
		if (!_v0) {
			return 'http://';
		} else {
			return 'https://';
		}
	}();
	return A3(
		$elm$url$Url$addPrefixed,
		'#',
		url.b8,
		A3(
			$elm$url$Url$addPrefixed,
			'?',
			url.cA,
			_Utils_ap(
				A2(
					$elm$url$Url$addPort,
					url.cu,
					_Utils_ap(http, url.cc)),
				url.cs)));
};
var $author$project$Main$toggleFullscreen = _Platform_outgoingPort(
	'toggleFullscreen',
	function ($) {
		return $elm$json$Json$Encode$null;
	});
var $elm$core$String$trim = _String_trim;
var $author$project$Stage$Player$FullScreen = 1;
var $author$project$Stage$Player$goFlow = F4(
	function (script, fromIndex, flow, playback) {
		var _v0 = A3($author$project$Stage$Player$resolveFlow, script, fromIndex, flow);
		if (!_v0.$) {
			var nextIndex = _v0.a;
			return A3($author$project$Stage$Player$enterBeat, script, nextIndex, playback);
		} else {
			return A2($author$project$Stage$Player$finish, script, playback);
		}
	});
var $author$project$Stage$Player$advanceLine = F2(
	function (script, playback) {
		var _v0 = A2($author$project$Stage$Player$currentBeat, script, playback);
		if ((!_v0.$) && (!_v0.a.$)) {
			var line = _v0.a.a;
			return A4($author$project$Stage$Player$goFlow, script, playback.I, line.q, playback);
		} else {
			return _Utils_Tuple2(playback, _List_Nil);
		}
	});
var $author$project$Stage$Player$moveSelection = F3(
	function (direction, script, playback) {
		var _v0 = A2($author$project$Stage$Player$currentBeat, script, playback);
		if ((!_v0.$) && (_v0.a.$ === 1)) {
			var choiceBeat = _v0.a.a;
			var selectable = A2(
				$elm$core$List$filter,
				function ($) {
					return $.aU;
				},
				choiceBeat.cr);
			if (!selectable.b) {
				return playback;
			} else {
				var options = selectable;
				var currentPos = A2(
					$elm$core$Maybe$withDefault,
					0,
					A2(
						$elm$core$Maybe$map,
						$elm$core$Tuple$first,
						$elm$core$List$head(
							A2(
								$elm$core$List$filter,
								function (_v3) {
									var option = _v3.b;
									return _Utils_eq(option.aX, playback.aa);
								},
								A2($elm$core$List$indexedMap, $elm$core$Tuple$pair, options)))));
				var nextPos = A2(
					$elm$core$Basics$modBy,
					$elm$core$List$length(options),
					currentPos + direction);
				var nextOption = $elm$core$List$head(
					A2($elm$core$List$drop, nextPos, options));
				if (!nextOption.$) {
					var option = nextOption.a;
					return _Utils_update(
						playback,
						{aa: option.aX});
				} else {
					return playback;
				}
			}
		} else {
			return playback;
		}
	});
var $author$project$Stage$Player$ChoiceMade = function (a) {
	return {$: 0, a: a};
};
var $author$project$Stage$Player$applyVarOp = F2(
	function (op, vars) {
		switch (op.$) {
			case 0:
				var key = op.a;
				return A3($elm$core$Dict$insert, key, 1, vars);
			case 1:
				var key = op.a;
				return A2($elm$core$Dict$remove, key, vars);
			default:
				var key = op.a;
				var delta = op.b;
				return A3(
					$elm$core$Dict$update,
					key,
					function (current) {
						return $elm$core$Maybe$Just(
							A2($elm$core$Maybe$withDefault, 0, current) + delta);
					},
					vars);
		}
	});
var $author$project$Stage$Player$pickOption = F3(
	function (script, optionIndex, playback) {
		var _v0 = A2($author$project$Stage$Player$currentBeat, script, playback);
		if ((!_v0.$) && (_v0.a.$ === 1)) {
			var choiceBeat = _v0.a.a;
			var _v1 = $elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function (option) {
						return _Utils_eq(option.aX, optionIndex);
					},
					choiceBeat.cr));
			if (!_v1.$) {
				var option = _v1.a;
				if (option.aU) {
					var picked = {bQ: choiceBeat.c, aA: option.aA, cq: option.aX};
					var playback1 = _Utils_update(
						playback,
						{
							c9: A2($elm$core$List$cons, picked, playback.c9),
							dl: false,
							bb: A3($elm$core$List$foldl, $author$project$Stage$Player$applyVarOp, playback.bb, option.bb)
						});
					var _v2 = A4($author$project$Stage$Player$goFlow, script, playback.I, option.q, playback1);
					var playback2 = _v2.a;
					var outcomes = _v2.b;
					return _Utils_Tuple2(
						playback2,
						A2(
							$elm$core$List$cons,
							$author$project$Stage$Player$ChoiceMade(picked),
							outcomes));
				} else {
					return _Utils_Tuple2(playback, _List_Nil);
				}
			} else {
				return _Utils_Tuple2(playback, _List_Nil);
			}
		} else {
			return _Utils_Tuple2(playback, _List_Nil);
		}
	});
var $author$project$Stage$Player$updatePlaying = F3(
	function (msg, script, playback) {
		var _v0 = playback.aE;
		if (_v0.$ === 1) {
			return _Utils_Tuple2(playback, _List_Nil);
		} else {
			switch (msg.$) {
				case 0:
					var _v2 = A2($author$project$Stage$Player$currentBeat, script, playback);
					if ((!_v2.$) && (!_v2.a.$)) {
						var line = _v2.a.a;
						return (_Utils_cmp(
							playback.aF,
							$elm$core$String$length(line.z)) < 0) ? _Utils_Tuple2(
							_Utils_update(
								playback,
								{aF: playback.aF + 1}),
							_List_Nil) : _Utils_Tuple2(playback, _List_Nil);
					} else {
						return _Utils_Tuple2(playback, _List_Nil);
					}
				case 1:
					if (!playback.dl) {
						return _Utils_Tuple2(playback, _List_Nil);
					} else {
						var _v3 = A2($author$project$Stage$Player$currentBeat, script, playback);
						_v3$2:
						while (true) {
							if (!_v3.$) {
								switch (_v3.a.$) {
									case 0:
										return A2($author$project$Stage$Player$advanceLine, script, playback);
									case 1:
										return _Utils_Tuple2(
											_Utils_update(
												playback,
												{dl: false}),
											_List_Nil);
									default:
										break _v3$2;
								}
							} else {
								break _v3$2;
							}
						}
						return _Utils_Tuple2(
							_Utils_update(
								playback,
								{dl: false}),
							_List_Nil);
					}
				case 2:
					var key = msg.a;
					var isRepeat = msg.b;
					switch (key) {
						case 0:
							if (isRepeat) {
								return _Utils_Tuple2(playback, _List_Nil);
							} else {
								var _v5 = A2($author$project$Stage$Player$currentBeat, script, playback);
								if ((!_v5.$) && (!_v5.a.$)) {
									return A2(
										$author$project$Stage$Player$advanceLine,
										script,
										_Utils_update(
											playback,
											{dl: true}));
								} else {
									return _Utils_Tuple2(playback, _List_Nil);
								}
							}
						case 1:
							var _v6 = A2($author$project$Stage$Player$currentBeat, script, playback);
							_v6$2:
							while (true) {
								if (!_v6.$) {
									switch (_v6.a.$) {
										case 0:
											return A2($author$project$Stage$Player$advanceLine, script, playback);
										case 1:
											return A3($author$project$Stage$Player$pickOption, script, playback.aa, playback);
										default:
											break _v6$2;
									}
								} else {
									break _v6$2;
								}
							}
							return _Utils_Tuple2(playback, _List_Nil);
						case 3:
							return _Utils_Tuple2(
								A3($author$project$Stage$Player$moveSelection, 1, script, playback),
								_List_Nil);
						case 2:
							return _Utils_Tuple2(
								A3($author$project$Stage$Player$moveSelection, -1, script, playback),
								_List_Nil);
						default:
							return _Utils_Tuple2(playback, _List_Nil);
					}
				case 3:
					var key = msg.a;
					if (!key) {
						return _Utils_Tuple2(
							_Utils_update(
								playback,
								{dl: false}),
							_List_Nil);
					} else {
						return _Utils_Tuple2(playback, _List_Nil);
					}
				case 4:
					var _v8 = A2($author$project$Stage$Player$currentBeat, script, playback);
					if ((!_v8.$) && (!_v8.a.$)) {
						return A2($author$project$Stage$Player$advanceLine, script, playback);
					} else {
						return _Utils_Tuple2(playback, _List_Nil);
					}
				case 5:
					var optionIndex = msg.a;
					var _v9 = A2($author$project$Stage$Player$currentBeat, script, playback);
					if ((!_v9.$) && (_v9.a.$ === 1)) {
						return A3($author$project$Stage$Player$pickOption, script, optionIndex, playback);
					} else {
						return _Utils_Tuple2(playback, _List_Nil);
					}
				case 9:
					return _Utils_Tuple2(playback, _List_Nil);
				case 6:
					return _Utils_Tuple2(playback, _List_Nil);
				case 7:
					return _Utils_Tuple2(playback, _List_Nil);
				default:
					return _Utils_Tuple2(playback, _List_Nil);
			}
		}
	});
var $author$project$Stage$Player$update = F3(
	function (msg, script, playback) {
		switch (msg.$) {
			case 6:
				return _Utils_Tuple2(
					_Utils_update(
						playback,
						{ac: !playback.ac}),
					_List_Nil);
			case 7:
				return _Utils_Tuple2(
					_Utils_update(
						playback,
						{ab: !playback.ab}),
					_List_Nil);
			case 8:
				return _Utils_Tuple2(
					_Utils_update(
						playback,
						{
							ae: function () {
								var _v1 = playback.ae;
								if (!_v1) {
									return 1;
								} else {
									return 0;
								}
							}()
						}),
					_List_Nil);
			default:
				return A3($author$project$Stage$Player$updatePlaying, msg, script, playback);
		}
	});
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
					return _Utils_eq(item.Q, itemId);
				},
				A2(
					$elm$core$List$concatMap,
					function (l) {
						return l.aG;
					},
					$elm$core$Dict$values(state.dx))));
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
			var _v1 = item.cL;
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
					A2($elm$core$Dict$get, itemId, state.b0));
				var player = state.dF;
				var limitOk = function () {
					var _v2 = item.aw;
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
						if (_Utils_cmp(player.an, player.aD) > -1) {
							return _Utils_Tuple2(
								state,
								$author$project$Domain$Types$ActionFailure(
									{a: '體力已滿', b: 4}));
						} else {
							var updatedUses = A3($elm$core$Dict$insert, itemId, used + 1, state.b0);
							var updatedPlayer = _Utils_update(
								player,
								{
									cg: A2($author$project$Domain$Engine$consumeItem, itemId, player.cg),
									an: A3($author$project$Domain$Engine$clamp, 0, player.aD, player.an + restore)
								});
							return _Utils_Tuple2(
								_Utils_update(
									state,
									{b0: updatedUses, dF: updatedPlayer}),
								$author$project$Domain$Types$ActionSuccess(
									{
										h: 0,
										p: $elm$core$Maybe$Just(
											'使用 ' + (item.co + ('，回復 ' + ($elm$core$String$fromInt(restore) + ' 體力'))))
									}));
						}
					}
				}
			}
		}
	});
var $author$project$Main$updateCore = F2(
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
							model.bn,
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
						{bI: url}),
					$elm$core$Platform$Cmd$none);
			case 2:
				var tab = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: $author$project$Main$NormalMode, l: tab, d: $elm$core$Maybe$Nothing}),
					$author$project$Main$playSfx('sfx_click'));
			case 3:
				var locationId = msg.a;
				var _v2 = A2($author$project$Domain$Engine$enterLocation, locationId, model.bE);
				var newState = _v2.a;
				var result = _v2.b;
				if (!result.$) {
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								e: $author$project$Main$LocationMode(locationId),
								bE: newState,
								d: $elm$core$Maybe$Nothing
							}),
						$author$project$Main$playSfx('sfx_click'));
				} else {
					var message = result.a.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								d: $elm$core$Maybe$Just(message)
							}),
						$author$project$Main$playSfx('sfx_error'));
				}
			case 4:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: $author$project$Main$NormalMode, l: 0, d: $elm$core$Maybe$Nothing}),
					$author$project$Main$playSfx('sfx_cancel'));
			case 5:
				var locationId = msg.a;
				var actionId = msg.b;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A3($author$project$Domain$Engine$executeMapAction, model.bE, locationId, actionId));
			case 6:
				var itemId = msg.a;
				var quantity = msg.b;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A3($author$project$Domain$Engine$buyItem, model.bE, itemId, quantity));
			case 7:
				var itemId = msg.a;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A2($author$project$Domain$Engine$useSupplyItem, model.bE, itemId));
			case 8:
				var slotIndex = msg.a;
				var heroineId = msg.b;
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					A3($author$project$Domain$Engine$switchFocus, model.bE, slotIndex, heroineId));
			case 9:
				var eventId = msg.a;
				var prompt = {B: eventId, a: ''};
				var _v4 = A3($author$project$Domain$Engine$startEvent, model.bE, eventId, false);
				var newState = _v4.a;
				var result = _v4.b;
				if (result.$ === 1) {
					var reason = result.a.b;
					var message = result.a.a;
					var sfx = (reason === 5) ? 'sfx_cancel' : 'sfx_error';
					return (reason === 5) ? _Utils_Tuple2(
						_Utils_update(
							model,
							{
								k: $elm$core$Maybe$Just(
									_Utils_update(
										prompt,
										{a: message})),
								bE: newState,
								d: $elm$core$Maybe$Nothing
							}),
						$author$project$Main$playSfx(sfx)) : _Utils_Tuple2(
						_Utils_update(
							model,
							{
								k: $elm$core$Maybe$Nothing,
								bE: newState,
								d: $elm$core$Maybe$Just(message)
							}),
						$author$project$Main$playSfx(sfx));
				} else {
					var _v6 = A2(
						$author$project$Main$applyResult,
						_Utils_update(
							model,
							{k: $elm$core$Maybe$Nothing}),
						_Utils_Tuple2(newState, result));
					var nextModel = _v6.a;
					return _Utils_Tuple2(
						A2($author$project$Main$openEventStage, nextModel, eventId),
						$author$project$Main$playSfx('sfx_event_start'));
				}
			case 10:
				var _v7 = model.k;
				if (_v7.$ === 1) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var prompt = _v7.a;
					var _v8 = A3($author$project$Domain$Engine$startEvent, model.bE, prompt.B, true);
					var newState = _v8.a;
					var result = _v8.b;
					if (result.$ === 1) {
						var message = result.a.a;
						return _Utils_Tuple2(
							_Utils_update(
								model,
								{
									k: $elm$core$Maybe$Nothing,
									bE: newState,
									d: $elm$core$Maybe$Just(message)
								}),
							$author$project$Main$playSfx('sfx_error'));
					} else {
						var _v10 = A2(
							$author$project$Main$applyResult,
							_Utils_update(
								model,
								{k: $elm$core$Maybe$Nothing}),
							_Utils_Tuple2(newState, result));
						var nextModel = _v10.a;
						return _Utils_Tuple2(
							A2($author$project$Main$openEventStage, nextModel, prompt.B),
							$author$project$Main$playSfx('sfx_event_start'));
					}
				}
			case 11:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							k: $elm$core$Maybe$Nothing,
							d: $elm$core$Maybe$Just('已取消，可先處理尚未完成的主動事件。')
						}),
					$author$project$Main$playSfx('sfx_cancel'));
			case 12:
				return A2(
					$author$project$Main$applyResult,
					_Utils_update(
						model,
						{e: $author$project$Main$NormalMode, l: 0, d: $elm$core$Maybe$Nothing}),
					$author$project$Domain$Engine$acknowledgeSettlement(model.bE));
			case 13:
				var _v11 = model.az;
				if (_v11.$ === 1) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var gameData = _v11.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								e: $author$project$Main$NormalMode,
								k: $elm$core$Maybe$Nothing,
								g: $elm$core$Maybe$Nothing,
								G: $elm$core$Maybe$Nothing,
								y: $elm$core$Maybe$Nothing,
								bE: $author$project$Domain$Engine$newGame(gameData),
								l: 0,
								d: $elm$core$Maybe$Just('新的三週開始了。')
							}),
						$author$project$Main$playSfx('sfx_confirm'));
				}
			case 14:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{d: $elm$core$Maybe$Nothing}),
					$elm$core$Platform$Cmd$none);
			case 19:
				return _Utils_Tuple2(
					model,
					$author$project$Main$toggleFullscreen(0));
			case 20:
				var active = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{aY: active}),
					$elm$core$Platform$Cmd$none);
			case 21:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{al: !model.al}),
					$author$project$Main$setMuted(!model.al));
			case 22:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{e: $author$project$Main$NormalMode, k: $elm$core$Maybe$Nothing, S: 0, g: $elm$core$Maybe$Nothing, l: 0, N: 0, A: $elm$core$Maybe$Nothing, d: $elm$core$Maybe$Nothing}),
					$elm$core$Platform$Cmd$batch(
						_List_fromArray(
							[
								$author$project$Main$loadSlots(0),
								$author$project$Main$playSfx('sfx_cancel')
							])));
			case 23:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{N: 1, A: $elm$core$Maybe$Nothing}),
					$author$project$Main$playSfx('sfx_click'));
			case 25:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{N: 2, A: $elm$core$Maybe$Nothing}),
					$author$project$Main$playSfx('sfx_click'));
			case 26:
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{N: 0, A: $elm$core$Maybe$Nothing}),
					$author$project$Main$playSfx('sfx_cancel'));
			case 24:
				var _v12 = $author$project$Domain$Save$lastEntry(model.F);
				if (_v12.$ === 1) {
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								A: $elm$core$Maybe$Just('尚無遊玩紀錄，請先選擇「新遊戲」建立記憶槽。')
							}),
						$author$project$Main$playSfx('sfx_error'));
				} else {
					var entry = _v12.a;
					return A2($author$project$Main$loadEntry, model, entry);
				}
			case 27:
				var slot = msg.a;
				var _v13 = model.az;
				if (_v13.$ === 1) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var gameData = _v13.a;
					var newState = $author$project$Domain$Engine$newGame(gameData);
					var nextModel = _Utils_update(
						model,
						{
							ag: $elm$core$Maybe$Just(slot),
							e: $author$project$Main$NormalMode,
							k: $elm$core$Maybe$Nothing,
							S: 1,
							g: $elm$core$Maybe$Nothing,
							G: $elm$core$Maybe$Nothing,
							y: $elm$core$Maybe$Nothing,
							bE: newState,
							l: 0,
							N: 0,
							A: $elm$core$Maybe$Nothing,
							d: $elm$core$Maybe$Just(
								'新的三週開始，之後每推進一個時段會自動記憶至記憶槽 ' + ($elm$core$String$fromInt(slot) + '。'))
						});
					return _Utils_Tuple2(
						nextModel,
						$elm$core$Platform$Cmd$batch(
							_List_fromArray(
								[
									$author$project$Main$saveSlot(
									A2($author$project$Domain$Save$encodePayload, slot, newState)),
									$author$project$Main$playSfx('sfx_confirm')
								])));
				}
			case 28:
				var slot = msg.a;
				var _v14 = A2($author$project$Domain$Save$entryAt, slot, model.F);
				if (_v14.$ === 1) {
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								A: $elm$core$Maybe$Just(
									'記憶槽 ' + ($elm$core$String$fromInt(slot) + ' 是空的。'))
							}),
						$author$project$Main$playSfx('sfx_error'));
				} else {
					var entry = _v14.a;
					return A2($author$project$Main$loadEntry, model, entry);
				}
			case 29:
				var value = msg.a;
				var _v15 = A2($elm$json$Json$Decode$decodeValue, $author$project$Domain$Save$decodeStore, value);
				if (!_v15.$) {
					var store = _v15.a;
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{F: store}),
						$elm$core$Platform$Cmd$none);
				} else {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				}
			case 15:
				var value = msg.a;
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{G: $elm$core$Maybe$Nothing, aJ: value}),
					$elm$core$Platform$Cmd$none);
			case 16:
				var eventId = $elm$core$String$trim(model.aJ);
				var _v16 = A2($elm$core$Dict$get, eventId, model.bE.aj);
				if (_v16.$ === 1) {
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								G: $elm$core$Maybe$Just('找不到事件「' + (eventId + '」，請確認事件 ID 是否正確。')),
								y: $elm$core$Maybe$Nothing
							}),
						$elm$core$Platform$Cmd$none);
				} else {
					var ev = _v16.a;
					var script = A3($author$project$Contract$StageAdapter$scriptFromEvent, model.n, model.bE, ev);
					return _Utils_Tuple2(
						_Utils_update(
							model,
							{
								g: $elm$core$Maybe$Just(
									{
										M: $author$project$Stage$Player$init(script),
										Y: $author$project$Main$TestPlayback,
										_: script
									}),
								G: $elm$core$Maybe$Nothing,
								y: $elm$core$Maybe$Nothing
							}),
						$author$project$Main$playSfx('sfx_event_start'));
				}
			case 17:
				var script = $author$project$Contract$StageAdapter$demoScript(model.n);
				return _Utils_Tuple2(
					_Utils_update(
						model,
						{
							g: $elm$core$Maybe$Just(
								{
									M: $author$project$Stage$Player$init(script),
									Y: $author$project$Main$TestPlayback,
									_: script
								}),
							G: $elm$core$Maybe$Nothing,
							y: $elm$core$Maybe$Nothing
						}),
					$author$project$Main$playSfx('sfx_event_start'));
			default:
				var subMsg = msg.a;
				var _v17 = model.g;
				if (_v17.$ === 1) {
					return _Utils_Tuple2(model, $elm$core$Platform$Cmd$none);
				} else {
					var session = _v17.a;
					if (subMsg.$ === 9) {
						var _v19 = session.Y;
						if (!_v19.$) {
							return _Utils_Tuple2(
								_Utils_update(
									model,
									{g: $elm$core$Maybe$Nothing}),
								$author$project$Main$playSfx('sfx_cancel'));
						} else {
							return _Utils_Tuple2(
								_Utils_update(
									model,
									{
										e: $author$project$Main$NormalMode,
										g: $elm$core$Maybe$Nothing,
										bE: $author$project$Main$clearActiveDialogue(model.bE),
										d: $elm$core$Maybe$Just('已放棄事件。')
									}),
								$author$project$Main$playSfx('sfx_cancel'));
						}
					} else {
						var _v20 = A3($author$project$Stage$Player$update, subMsg, session._, session.M);
						var nextPlayback = _v20.a;
						var outcomes = _v20.b;
						var sfxCmd = A4($author$project$Main$playbackSfx, session._, session.M, nextPlayback, subMsg);
						var completedResult = $elm$core$List$head(
							A2(
								$elm$core$List$filterMap,
								function (outcome) {
									if (outcome.$ === 1) {
										var result = outcome.a;
										return $elm$core$Maybe$Just(result);
									} else {
										return $elm$core$Maybe$Nothing;
									}
								},
								outcomes));
						if (completedResult.$ === 1) {
							return _Utils_Tuple2(
								_Utils_update(
									model,
									{
										g: $elm$core$Maybe$Just(
											_Utils_update(
												session,
												{M: nextPlayback}))
									}),
								sfxCmd);
						} else {
							var result = completedResult.a;
							var _v22 = session.Y;
							if (!_v22.$) {
								return _Utils_Tuple2(
									_Utils_update(
										model,
										{
											g: $elm$core$Maybe$Nothing,
											y: $elm$core$Maybe$Just(result)
										}),
									$elm$core$Platform$Cmd$batch(
										_List_fromArray(
											[
												sfxCmd,
												$author$project$Main$playSfx('sfx_settlement')
											])));
							} else {
								var _v23 = A2($author$project$Main$finishEventPlayback, model, result);
								var nextModel = _v23.a;
								var cmd = _v23.b;
								return _Utils_Tuple2(
									nextModel,
									$elm$core$Platform$Cmd$batch(
										_List_fromArray(
											[sfxCmd, cmd])));
							}
						}
					}
				}
		}
	});
var $author$project$Main$update = F2(
	function (msg, model) {
		var _v0 = A2($author$project$Main$updateCore, msg, model);
		var nextModel = _v0.a;
		var cmd = _v0.b;
		var desired = $author$project$Main$desiredBgm(nextModel);
		var bgmCmd = _Utils_eq(desired, model.av) ? $elm$core$Platform$Cmd$none : $author$project$Main$setBgm(desired);
		return _Utils_Tuple2(
			_Utils_update(
				nextModel,
				{av: desired}),
			$elm$core$Platform$Cmd$batch(
				_List_fromArray(
					[
						cmd,
						bgmCmd,
						A2($author$project$Main$autoSaveCmd, model, nextModel)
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
var $elm$html$Html$h2 = _VirtualDom_node('h2');
var $elm$virtual_dom$VirtualDom$node = function (tag) {
	return _VirtualDom_node(
		_VirtualDom_noScript(tag));
};
var $elm$html$Html$node = $elm$virtual_dom$VirtualDom$node;
var $elm$html$Html$p = _VirtualDom_node('p');
var $elm$html$Html$pre = _VirtualDom_node('pre');
var $author$project$Main$styles = '\r\n:root {\r\n  --bg: #14101a;\r\n  --surface: #ffffff;\r\n  --surface-alt: #fbf1ee;\r\n  --ink: #3b3038;\r\n  --muted: #8a7a83;\r\n  --line: #ecdde2;\r\n  --accent: #d96b8a;\r\n  --accent-deep: #b84d70;\r\n  --accent-soft: #f9e4eb;\r\n  --gold: #c9964c;\r\n  --ok: #4a9a6a;\r\n  --danger: #c95656;\r\n  --shadow: 0 0.429em 1.571em rgba(120, 70, 90, 0.08);\r\n  --fw: min(100vw, 177.7778vh);\r\n  --u: calc(var(--fw) / 1280);\r\n}\r\n* { box-sizing: border-box; }\r\nhtml, body { height: 100%; overflow: hidden; }\r\nbody {\r\n  margin: 0;\r\n  background: var(--bg);\r\n  color: var(--ink);\r\n  font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif;\r\n  font-size: 14px;\r\n  line-height: 1.6;\r\n}\r\n.frame-wrap {\r\n  position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;\r\n  background: radial-gradient(circle at 50% 40%, #261b29 0%, #100c14 72%);\r\n  overflow: hidden;\r\n}\r\n.frame {\r\n  position: relative;\r\n  width: var(--fw);\r\n  height: calc(var(--fw) * 0.5625);\r\n  overflow: hidden;\r\n  background: #2a1d26;\r\n  font-size: calc(14 * var(--u));\r\n  line-height: 1.6;\r\n  color: var(--ink);\r\n  box-shadow: 0 0 5.714em rgba(0, 0, 0, 0.55);\r\n  user-select: none;\r\n}\r\n.frame-bg {\r\n  position: absolute; inset: 0; background-color: #2a1d26;\r\n  background-size: cover; background-position: center;\r\n  background-image: linear-gradient(160deg, #3a2a34 0%, #5a3d4b 55%, #2e222b 100%);\r\n}\r\n.frame-bg::after {\r\n  content: ""; position: absolute; inset: 0; pointer-events: none;\r\n  background: linear-gradient(180deg, rgba(18, 10, 16, 0.42) 0%, rgba(18, 10, 16, 0.1) 32%, rgba(18, 10, 16, 0.34) 100%);\r\n}\r\n.hud {\r\n  position: absolute; z-index: 20;\r\n  top: 1.6%; left: 1.5%; right: 1.5%; height: 9.4%;\r\n  display: flex; align-items: center; gap: 0.857em;\r\n  padding: 0 1em;\r\n  background-color: rgba(255, 251, 252, 0.9);\r\n  background-image: var(--tex-card, none);\r\n  background-size: 14.286em 14.286em;\r\n  background-repeat: repeat;\r\n  backdrop-filter: blur(0.571em);\r\n  border: 1px solid rgba(255, 255, 255, 0.75);\r\n  border-radius: 0.929em;\r\n  box-shadow: 0 0.571em 1.714em rgba(20, 10, 16, 0.25);\r\n}\r\n.hud-brand { display: flex; align-items: center; gap: 0.357em; flex: none; }\r\n.brand-mark { font-size: 1.571em; color: var(--accent); line-height: 1; }\r\n.brand-title { font-size: 1.286em; font-weight: 700; letter-spacing: 0.086em; white-space: nowrap; }\r\n.hud-time { display: flex; gap: 0.429em; align-items: center; min-width: 0; overflow: hidden; }\r\n.pill {\r\n  padding: 0.179em 0.643em; border-radius: 71.357em; font-size: 0.821em; font-weight: 600;\r\n  background: var(--accent-soft); color: var(--accent-deep); border: 1px solid var(--line);\r\n  white-space: nowrap;\r\n}\r\n.pill-day { background: var(--ink); color: #fff; border-color: var(--ink); }\r\n.pill-holiday { background: #fff2d9; color: #a9701c; }\r\n.pill-weekday { background: #eef3f7; color: #5b7388; }\r\n.hud-resources { display: flex; align-items: center; gap: 0.5em; margin-left: auto; flex: none; }\r\n.stamina-block { width: 11.429em; flex: none; }\r\n.resource-label { font-size: 0.75em; font-weight: 700; color: var(--muted); white-space: nowrap; }\r\n.stamina-track {\r\n  height: 0.571em; border-radius: 7.071em; background: #f0e3e8; overflow: hidden; margin: 0.179em 0 0;\r\n}\r\n.stamina-fill { height: 100%; background: linear-gradient(90deg, #e58aa4, var(--accent)); border-radius: 7.071em; transition: width .3s; }\r\n.resource-chip {\r\n  display: flex; flex-direction: column; align-items: center; line-height: 1.15; flex: none;\r\n  padding: 0.143em 0.5em; border-radius: 0.571em; background: var(--surface); border: 1px solid var(--line);\r\n}\r\n.chip-label { font-size: 0.679em; color: var(--muted); }\r\n.chip-value { font-size: 1.071em; font-weight: 700; }\r\n.chip-value.money { color: var(--gold); }\r\n.icon-btn {\r\n  display: flex; align-items: center; gap: 0.286em; flex: none;\r\n  border: 1px solid var(--line); background: var(--surface); color: var(--accent-deep);\r\n  border-radius: 0.643em; padding: 0.286em 0.643em; font: inherit; font-size: 0.821em; font-weight: 700;\r\n  cursor: pointer; white-space: nowrap; transition: all .15s;\r\n}\r\n.icon-btn:hover { border-color: var(--accent); background: var(--accent-soft); }\r\n.icon-btn.muted { color: var(--muted); }\r\n.icon-btn-glyph { font-size: 0.929em; line-height: 1; }\r\n.nav {\r\n  position: absolute; z-index: 20;\r\n  left: 1.5%; top: 12.6%; width: 11.4%;\r\n  display: flex; flex-direction: column; gap: 0.571em;\r\n}\r\n.nav-btn {\r\n  width: 100%; height: 3.143em; padding: 0 0.571em;\r\n  border: 1px solid rgba(255, 255, 255, 0.7); border-radius: 0.786em;\r\n  background-color: rgba(255, 251, 252, 0.86); color: var(--ink);\r\n  background-image: var(--tex-panel, none);\r\n  background-size: 14.286em 14.286em;\r\n  background-repeat: repeat;\r\n  backdrop-filter: blur(0.429em);\r\n  font: inherit; font-size: 0.929em; font-weight: 700; letter-spacing: 0.036em;\r\n  cursor: pointer; transition: all .15s;\r\n  box-shadow: 0 0.286em 0.857em rgba(20, 10, 16, 0.18);\r\n}\r\n.nav-btn:hover { border-color: var(--accent); color: var(--accent-deep); transform: translateX(0.107em); }\r\n.nav-btn.active {\r\n  background-color: #d96b8a;\r\n  background-image: var(--tex-button, linear-gradient(135deg, #e17a9b, #c95880));\r\n  background-size: 9.143em 9.143em;\r\n  background-repeat: repeat;\r\n  background-blend-mode: soft-light;\r\n  color: #fff; border-color: transparent;\r\n  box-shadow: 0 0.429em 1.143em rgba(184, 77, 112, 0.42);\r\n}\r\n.content { position: absolute; z-index: 10; left: 14.4%; right: 1.5%; top: 12.6%; bottom: 2.4%; }\r\n.content > .panel { position: absolute; inset: 0; }\r\n.panel {\r\n  background-color: rgba(255, 252, 253, 0.93);\r\n  background-image: var(--tex-panel, none);\r\n  background-size: 14.286em 14.286em;\r\n  background-repeat: repeat;\r\n  backdrop-filter: blur(0.571em);\r\n  border: 1px solid rgba(255, 255, 255, 0.75); border-radius: 1.143em;\r\n  padding: 1.143em 1.286em 1em; box-shadow: 0 0.714em 2.143em rgba(20, 10, 16, 0.28);\r\n  display: flex; flex-direction: column; overflow: hidden;\r\n}\r\n.panel-header { flex: none; display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 0.571em; margin-bottom: 0.857em; }\r\n.panel-header h2 { margin: 0; font-size: 1.286em; letter-spacing: 0.029em; }\r\n.header-left { display: flex; align-items: center; gap: 0.857em; }\r\n.subtitle { font-size: 0.857em; color: var(--muted); }\r\n.panel-scroll { flex: 1; min-height: 0; overflow-y: auto; padding-right: 0.429em; }\r\n.panel-scroll::-webkit-scrollbar { width: 0.357em; }\r\n.panel-scroll::-webkit-scrollbar-thumb { background: #e3cfd7; border-radius: 71.357em; }\r\n.panel-scroll::-webkit-scrollbar-track { background: transparent; }\r\n.section-title { font-size: 1em; margin: 0.286em 0 0.714em; color: var(--accent-deep); }\r\n.panel-scroll > .section-title:first-child { margin-top: 0; }\r\n.location-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; }\r\n.profile-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; align-items: start; }\r\n.card {\r\n  background-color: var(--surface);\r\n  background-image: var(--tex-card, none);\r\n  background-size: 12.857em 12.857em;\r\n  background-repeat: repeat;\r\n  border: 1px solid var(--line); border-radius: 0.857em;\r\n  padding: 1em; display: flex; flex-direction: column; gap: 0.571em;\r\n}\r\n.location-card {\r\n  background-color: #fff;\r\n  background-image: var(--tex-card, linear-gradient(180deg, #fff 0%, #fff9fb 100%));\r\n  background-size: 12.857em 12.857em;\r\n  background-repeat: repeat;\r\n  padding: 0; overflow: hidden; gap: 0;\r\n}\r\n.location-cover {\r\n  position: relative; aspect-ratio: 16 / 9; background-size: cover; background-position: center;\r\n  background-color: #f3e6ea; display: flex; align-items: flex-end;\r\n}\r\n.location-cover::after {\r\n  content: ""; position: absolute; inset: 0;\r\n  background: linear-gradient(180deg, rgba(40, 24, 32, 0) 45%, rgba(40, 24, 32, 0.62) 100%);\r\n  pointer-events: none;\r\n}\r\n.location-cover-overlay {\r\n  position: relative; z-index: 1; width: 100%; display: flex; align-items: center;\r\n  justify-content: space-between; gap: 0.571em; padding: 0.714em 0.857em;\r\n}\r\n.location-cover-title { margin: 0; font-size: 1.143em; color: #fff; text-shadow: 0 1px 0.357em rgba(0, 0, 0, 0.55); }\r\n.location-body { padding: 0.857em; display: flex; flex-direction: column; gap: 0.714em; }\r\n.heroine-badges { display: flex; align-items: center; gap: 0.714em; flex-wrap: wrap; min-height: 3em; }\r\n.heroine-badges-empty { min-height: 3em; }\r\n.heroine-badge { display: flex; align-items: center; gap: 0.429em; }\r\n.heroine-avatar {\r\n  width: 2.714em; height: 2.714em; border-radius: 50%; flex: none;\r\n  background-size: cover; background-position: center top; background-color: var(--accent-soft);\r\n  border: 0.143em solid #fff; box-shadow: 0 0.143em 0.571em rgba(120, 70, 90, 0.22);\r\n  display: flex; align-items: center; justify-content: center;\r\n}\r\n.heroine-avatar-locked { background-color: #141016; border-color: #6b5b66; }\r\n.heroine-avatar-q { font-size: 1.6em; font-weight: 800; color: #e8d9c8; line-height: 1; }\r\n.heroine-badge-name { font-size: 0.857em; font-weight: 700; color: var(--accent-deep); }\r\n.card-title-row { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }\r\n.card-title-row h3 { margin: 0; font-size: 1.071em; }\r\n.card-meta { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.429em; min-height: 1.714em; }\r\n.heroine-tags { display: flex; gap: 0.357em; flex-wrap: wrap; }\r\n.heroine-tag { font-size: 0.786em; padding: 0.143em 0.571em; border-radius: 0.571em; background: var(--accent-soft); color: var(--accent-deep); font-weight: 600; }\r\n.muted { color: var(--muted); font-size: 0.857em; }\r\n.muted-center { text-align: center; color: var(--muted); padding: 2.857em; }\r\n.badge { font-size: 0.786em; font-weight: 700; padding: 0.143em 0.571em; border-radius: 71.357em; white-space: nowrap; }\r\n.badge-event { background: #ffe9d6; color: #b96c20; }\r\n.badge-shop, .badge-ready { background: #e5f6ec; color: var(--ok); }\r\n.badge-trust { background: var(--accent-soft); color: var(--accent-deep); }\r\n.badge-passive { background: #fff0d9; color: #b9771f; }\r\n.badge-active { background: #e8f0fb; color: #4a75b0; }\r\n.badge-cool { background: #f0e9ed; color: var(--muted); }\r\n.badge-muted { background: #f2ecf0; color: var(--muted); }\r\n.badge-danger { background: #fde8e8; color: var(--danger); }\r\n.btn {\r\n  border: none; border-radius: 0.643em; padding: 0.643em 1.143em; font: inherit; font-weight: 700;\r\n  cursor: pointer; transition: all .15s; align-self: flex-start;\r\n}\r\n.btn:disabled { opacity: .45; cursor: not-allowed; }\r\n.btn-primary {\r\n  background-color: var(--accent);\r\n  background-image: var(--tex-button, none);\r\n  background-size: 9.143em 9.143em;\r\n  background-repeat: repeat;\r\n  background-blend-mode: soft-light;\r\n  color: #fff;\r\n}\r\n.btn-primary:hover:not(:disabled) { background-color: var(--accent-deep); }\r\n.btn-romance {\r\n  background-color: #d96b8a;\r\n  background-image: var(--tex-button, linear-gradient(90deg, #e17a9b, #c95880));\r\n  background-size: 9.143em 9.143em;\r\n  background-repeat: repeat;\r\n  background-blend-mode: soft-light;\r\n  color: #fff;\r\n}\r\n.btn-romance:hover:not(:disabled) { filter: brightness(.94); }\r\n.btn-outline {\r\n  background-color: #fff;\r\n  background-image: var(--tex-card, none);\r\n  background-size: 12.857em 12.857em;\r\n  background-repeat: repeat;\r\n  color: var(--accent-deep); border: 1px solid var(--accent);\r\n}\r\n.btn-outline:hover:not(:disabled) { background-color: var(--accent-soft); }\r\n.btn-ghost { background: transparent; color: var(--muted); }\r\n.btn-ghost:hover { color: var(--ink); }\r\n.btn-danger {\r\n  background-color: var(--danger);\r\n  background-image: var(--tex-button, none);\r\n  background-size: 9.143em 9.143em;\r\n  background-repeat: repeat;\r\n  background-blend-mode: soft-light;\r\n  color: #fff;\r\n}\r\n.btn-sm { padding: 0.429em 0.857em; font-size: 0.857em; }\r\n.btn-xs { padding: 0.286em 0.643em; font-size: 0.786em; }\r\n.detail-view { position: absolute; inset: 0; }\r\n.detail-stands {\r\n  position: absolute; top: 0; bottom: 0; left: 22%; right: 22%; z-index: 0;\r\n  display: flex; align-items: flex-end; justify-content: center; gap: 0.857em; pointer-events: none;\r\n}\r\n.detail-hero-stand {\r\n  height: 94%; width: auto; max-width: 32%; object-fit: contain;\r\n  transform-origin: center bottom; filter: drop-shadow(0 0.571em 1.429em rgba(20, 10, 16, 0.5));\r\n}\r\n.detail-panel { position: absolute; top: 0; bottom: 0; z-index: 1; }\r\n.detail-panel-left { left: 0; width: 34%; }\r\n.detail-panel-right { right: 0; width: 34%; }\r\n.stack, .stack-sm { display: flex; flex-direction: column; gap: 0.714em; }\r\n.row-card { flex-direction: row; align-items: center; justify-content: space-between; gap: 0.857em; }\r\n.row-main { display: flex; align-items: center; gap: 0.857em; flex: 1; min-width: 0; }\r\n.row-info { flex: 1; min-width: 0; }\r\n.row-title { font-weight: 700; display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }\r\n.row-desc { font-size: 0.857em; color: var(--muted); }\r\n.row-meta { font-size: 0.786em; color: var(--gold); }\r\n.row-warn { font-size: 0.786em; color: var(--danger); }\r\n.price-tag { font-size: 0.857em; color: var(--gold); font-weight: 700; }\r\n.qty-tag { font-size: 0.857em; color: var(--accent-deep); }\r\n/* 道具卡片網格：讓道具圖有足夠顯示空間 */\r\n.item-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; align-items: stretch; }\r\n.item-grid-shop { grid-template-columns: repeat(2, 1fr); }\r\n.item-card { padding: 0; overflow: hidden; gap: 0; }\r\n.item-card-art {\r\n  width: 100%; aspect-ratio: 1 / 1; background-color: #faf4f6;\r\n  background-size: contain; background-repeat: no-repeat; background-position: center;\r\n  border-bottom: 1px solid var(--line);\r\n}\r\n.item-card-art-fallback {\r\n  display: flex; align-items: center; justify-content: center;\r\n  background: var(--accent-soft); color: var(--accent-deep); font-size: 2.286em;\r\n}\r\n.item-card-body {\r\n  padding: 0.714em 0.857em 0.857em; display: flex; flex-direction: column; gap: 0.429em; flex: 1;\r\n}\r\n.item-card-title { font-weight: 700; display: flex; align-items: center; gap: 0.429em; flex-wrap: wrap; font-size: 0.929em; }\r\n.item-card-desc { font-size: 0.786em; color: var(--muted); line-height: 1.55; flex: 1; }\r\n.item-card-meta { font-size: 0.786em; color: var(--gold); }\r\n.item-card-warn { font-size: 0.786em; color: var(--danger); }\r\n.item-card-action { margin-top: 0.286em; }\r\n.item-card-action .btn { width: 100%; }\r\n.empty-note { color: var(--muted); }\r\n.event-row { border-top: 1px dashed var(--line); padding-top: 0.571em; display: flex; flex-direction: column; gap: 0.429em; align-items: flex-start; }\r\n.event-row:first-child { border-top: none; padding-top: 0; }\r\n.event-row-head { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }\r\n.revoke-warn { font-size: 0.786em; color: var(--danger); background: #fdeeee; padding: 0.286em 0.571em; border-radius: 0.429em; }\r\n.focus-slots { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.857em; margin-bottom: 1.286em; }\r\n.slot-index { font-size: 0.786em; color: var(--muted); font-weight: 700; }\r\n.slot-heroine { font-size: 1.071em; color: var(--accent-deep); }\r\n.switch-row { display: flex; gap: 0.429em; flex-wrap: wrap; }\r\n.focus-details { display: flex; flex-direction: column; gap: 1em; }\r\n.potential-event { border: 1px solid var(--line); border-radius: 0.714em; padding: 0.714em 0.857em; background: #fffdfd; }\r\n.potential-head { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }\r\n.time-hint { font-size: 0.786em; color: var(--gold); margin-top: 0.286em; }\r\n.condition-list { list-style: none; margin: 0.429em 0 0; padding: 0; font-size: 0.857em; }\r\n.condition-list li { padding: 1px 0; }\r\n.condition-list li.met { color: var(--ok); }\r\n.condition-list li.unmet { color: var(--muted); }\r\n.status-tag { font-size: 0.786em; font-weight: 700; margin-left: auto; }\r\n.status-locked { color: var(--muted); }\r\n.status-available { color: var(--ok); }\r\n.status-completed { color: var(--accent); }\r\n.status-expired, .status-revoked { color: var(--danger); }\r\n.profile-grid { align-items: start; }\r\n.profile-card { padding: 0; overflow: hidden; gap: 0; }\r\n.profile-visual {\r\n  position: relative;\r\n  height: 11.429em; display: flex; align-items: flex-end; justify-content: center; overflow: hidden;\r\n  background: linear-gradient(160deg, #fdf1f5 0%, #f8e6ec 60%, #f3e3ea 100%);\r\n  border-bottom: 1px solid var(--line);\r\n}\r\n.profile-visual.has-bg::after {\r\n  content: ""; position: absolute; inset: 0; pointer-events: none;\r\n  background: linear-gradient(to bottom, rgba(255, 255, 255, 0) 55%, rgba(255, 247, 250, 0.55) 100%);\r\n}\r\n.profile-portrait {\r\n  position: relative; z-index: 1;\r\n  width: 100%; height: 100%;\r\n  background-size: contain; background-repeat: no-repeat; background-position: center bottom;\r\n}\r\n.profile-location-tag {\r\n  position: absolute; top: 0.714em; left: 0.714em; z-index: 2;\r\n  font-size: 0.786em; font-weight: 700; color: var(--accent-deep);\r\n  background: rgba(255, 255, 255, 0.88); padding: 0.214em 0.714em; border-radius: 71.357em;\r\n  box-shadow: 0 0.143em 0.429em rgba(120, 70, 90, 0.18);\r\n}\r\n.profile-body { padding: 1em; display: flex; flex-direction: column; gap: 0.571em; }\r\n.profile-head { display: flex; align-items: center; gap: 0.714em; }\r\n.profile-avatar {\r\n  width: 3.714em; height: 3.714em; border-radius: 50%; flex: none;\r\n  background-size: cover; background-position: center top; background-color: var(--accent-soft);\r\n  border: 0.143em solid #fff; box-shadow: 0 0.143em 0.571em rgba(120, 70, 90, 0.22);\r\n}\r\n.profile-title { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }\r\n.profile-title h3 { margin: 0; font-size: 1.143em; }\r\n.bio { margin: 0; font-size: 0.929em; color: var(--ink); }\r\n.stage-tags { display: flex; gap: 0.429em; flex-wrap: wrap; }\r\n.intel-title { margin: 0.429em 0 0; font-size: 0.857em; color: var(--accent-deep); }\r\n.intel-list { margin: 0.286em 0 0; padding-left: 1.286em; font-size: 0.857em; }\r\n.intel-list li { margin-bottom: 0.286em; }\r\n.intel-cat { color: var(--accent-deep); font-weight: 700; }\r\n.toast {\r\n  position: absolute; right: 2%; bottom: 3.5%; max-width: 31.429em; z-index: 60;\r\n  background: var(--ink); color: #fff; padding: 0.714em 1em; border-radius: 0.714em;\r\n  box-shadow: 0 0.714em 2.143em rgba(0,0,0,.25); display: flex; align-items: center; gap: 0.857em;\r\n  font-size: 0.929em;\r\n}\r\n.toast-close { background: none; border: none; color: #e6c8d2; cursor: pointer; font-size: 1em; }\r\n.overlay {\r\n  position: absolute; inset: 0; z-index: 80;\r\n  background: rgba(30, 18, 26, .55); backdrop-filter: blur(0.214em);\r\n  display: flex; align-items: center; justify-content: center;\r\n  padding: 1.429em;\r\n}\r\n.modal {\r\n  background-color: var(--surface);\r\n  background-image: var(--tex-panel, none);\r\n  background-size: 14.286em 14.286em;\r\n  background-repeat: repeat;\r\n  border-radius: 1.143em; padding: 1.714em; width: 100%; max-width: 40em;\r\n  max-height: 92%; overflow-y: auto;\r\n  box-shadow: 0 1.429em 4.286em rgba(60, 30, 45, .35); border: 1px solid var(--line);\r\n}\r\n.modal-sm { max-width: 30em; }\r\n.modal h3 { margin: 0 0 0.714em; }\r\n.modal p { margin: 0 0 1em; }\r\n.modal-actions { display: flex; justify-content: flex-end; gap: 0.714em; margin-top: 1.286em; }\r\n.dialogue-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--line); padding-bottom: 0.714em; }\r\n.dialogue-event { font-size: 0.857em; color: var(--muted); font-weight: 700; }\r\n.speaker-row { display: flex; align-items: center; gap: 0.571em; margin-top: 1em; flex-wrap: wrap; }\r\n.speaker-name { font-size: 1.143em; font-weight: 700; color: var(--accent-deep); }\r\n.expr-tag { font-size: 0.786em; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 0.571em; border-radius: 0.429em; }\r\n.sfx-tag { font-size: 0.786em; color: var(--gold); }\r\n.dialogue-text { font-size: 1.143em; line-height: 1.9; margin: 0.857em 0 0.429em; min-height: 5em; }\r\n.choice-list { display: flex; flex-direction: column; gap: 0.571em; margin-top: 1em; }\r\n.choice-btn {\r\n  text-align: left; background: #fff; border: 1px solid var(--line); border-radius: 0.714em;\r\n  padding: 0.786em 1em; font: inherit; cursor: pointer; display: flex; justify-content: space-between;\r\n  align-items: center; gap: 0.714em; transition: all .15s;\r\n}\r\n.choice-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }\r\n.choice-btn.locked { opacity: .5; cursor: not-allowed; }\r\n.lock-reason { font-size: 0.786em; color: var(--muted); }\r\n.settlement-title { font-size: 1.143em; font-weight: 700; color: var(--accent-deep); margin-bottom: 0.714em; }\r\n.settlement-grid { display: flex; gap: 0.857em; margin-bottom: 0.857em; }\r\n.settlement-stat { flex: 1; background: var(--surface-alt); border-radius: 0.714em; padding: 0.571em 0.857em; display: flex; justify-content: space-between; }\r\n.settlement-label { font-size: 0.857em; color: var(--muted); }\r\n.delta-plus { color: var(--ok); font-weight: 700; }\r\n.delta-minus { color: var(--danger); font-weight: 700; }\r\n.settlement-line, .settlement-warn { font-size: 0.857em; margin-bottom: 0.571em; }\r\n.settlement-warn { color: var(--danger); background: #fdeeee; padding: 0.429em 0.714em; border-radius: 0.571em; }\r\n.settlement-block { font-size: 0.857em; margin-bottom: 0.571em; }\r\n.settlement-block ul { margin: 0.286em 0 0; padding-left: 1.286em; }\r\n.ending-modal { max-width: 41.429em; text-align: center; }\r\n.ending-kicker { font-size: 0.857em; color: var(--muted); letter-spacing: 0.214em; }\r\n.ending-title { font-size: 1.714em; color: var(--accent-deep); margin: 0.571em 0; }\r\n.ending-desc { font-size: 1em; color: var(--ink); }\r\n.ending-profile { text-align: left; flex-direction: row; align-items: center; flex-wrap: wrap; }\r\n.ending-profile .muted { flex-basis: 100%; }\r\n.ending-modal .modal-actions { justify-content: center; }\r\n\r\n/* ---- 行動統計頁 ---- */\r\n.stats-total {\r\n  font-size: 0.857em; font-weight: 700; color: var(--accent-deep);\r\n  background: var(--accent-soft); border: 1px solid var(--line);\r\n  padding: 0.214em 0.857em; border-radius: 0.571em;\r\n}\r\n.stats-locations { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.857em; }\r\n.stats-location { padding: 0.857em 1.143em; }\r\n.stats-location-head {\r\n  display: flex; align-items: baseline; justify-content: space-between; gap: 0.571em;\r\n  margin-bottom: 0.714em; padding-bottom: 0.429em; border-bottom: 1px solid var(--line);\r\n}\r\n.stats-location-name { font-size: 1.071em; font-weight: 700; color: var(--accent-deep); }\r\n.stats-location-subtotal { font-size: 0.786em; font-weight: 700; color: var(--muted); }\r\n.stats-rows { display: flex; flex-direction: column; gap: 0.571em; }\r\n.stats-row { display: flex; align-items: center; gap: 0.714em; }\r\n.stats-row-label { flex: 0 0 10.714em; font-size: 0.857em; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r\n.stats-bar-track { flex: 1; height: 0.571em; border-radius: 0.571em; background: var(--accent-soft); overflow: hidden; }\r\n.stats-bar-fill { height: 100%; border-radius: 0.571em; background: linear-gradient(90deg, #e58aa4, var(--accent)); transition: width .3s; }\r\n.stats-row-count { flex: 0 0 2.857em; text-align: right; font-size: 0.929em; font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }\r\n\r\n/* ---- 劇本測試頁 ---- */\r\n.test-play-row { display: flex; gap: 0.714em; flex-wrap: wrap; align-items: center; margin-bottom: 0.857em; }\r\n.test-input {\r\n  flex: 1 1 18.571em; min-width: 14.286em; padding: 0.714em 1em; border: 1px solid var(--line);\r\n  border-radius: 0.714em; font: inherit; background: #fffdfd; color: var(--ink);\r\n}\r\n.test-input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 0.214em rgba(217, 107, 138, 0.15); }\r\n.test-error { font-size: 0.857em; color: var(--danger); background: #fdeeee; padding: 0.571em 0.857em; border-radius: 0.571em; margin-bottom: 0.857em; }\r\n.test-section-title { font-size: 0.857em; font-weight: 700; color: var(--accent-deep); margin: 1em 0 0.571em; }\r\n.test-event-chips { display: flex; flex-wrap: wrap; gap: 0.571em; margin-bottom: 1em; }\r\n.test-event-chip {\r\n  display: flex; flex-direction: column; align-items: flex-start; gap: 1px; text-align: left;\r\n  background: #fffdfd; border: 1px solid var(--line); border-radius: 0.714em; padding: 0.5em 0.857em;\r\n  cursor: pointer; font: inherit; transition: all .12s;\r\n}\r\n.test-event-chip:hover { border-color: var(--accent); background: var(--accent-soft); }\r\n.test-chip-id { font-size: 0.786em; font-weight: 700; color: var(--accent-deep); font-family: Consolas, monospace; }\r\n.test-chip-title { font-size: 0.857em; color: var(--muted); }\r\n.test-result { background: var(--surface-alt); border: 1px solid var(--line); border-radius: 0.857em; padding: 1em 1.143em; margin-bottom: 0.857em; }\r\n.test-result-head { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; margin-bottom: 0.286em; }\r\n.test-result-head h3 { margin: 0; font-size: 1.071em; }\r\n.test-result-list { margin: 0.571em 0 0; padding-left: 1.429em; font-size: 0.929em; }\r\n.test-result-list li { margin-bottom: 0.286em; }\r\n.test-result-beat { font-family: Consolas, monospace; font-size: 0.857em; color: var(--accent-deep); font-weight: 700; }\r\n.test-help { font-size: 0.786em; color: var(--muted); margin-top: 0.857em; border-top: 1px dashed var(--line); padding-top: 0.714em; }\r\n\r\n/* ---- 舞台播放器 ---- */\r\n.stage-overlay {\r\n  position: absolute; inset: 0; z-index: 90; overflow: hidden;\r\n  display: flex; flex-direction: column; justify-content: flex-end;\r\n  background: #000;\r\n}\r\n.stage-scene {\r\n  position: absolute; inset: 0; background-color: #000;\r\n  background-size: cover; background-position: center;\r\n  background-image: linear-gradient(160deg, #3a2a34 0%, #5a3d4b 55%, #2e222b 100%);\r\n}\r\n.stage-scene::after {\r\n  content: ""; position: absolute; inset: 0; pointer-events: none;\r\n  background: linear-gradient(180deg, rgba(20, 12, 18, 0.18) 0%, rgba(20, 12, 18, 0.04) 45%, rgba(20, 12, 18, 0.72) 100%);\r\n}\r\n/* 劇院模式：事件圖只佔上方 72%、等比完整顯示（contain，不裁切），\r\n   未被背景圖覆蓋的留邊與下方 28% 對話框區皆為純黑 */\r\n.stage-mode-theater .stage-scene {\r\n  bottom: auto; height: 72%;\r\n  background-size: contain; background-repeat: no-repeat;\r\n  background-position: center center; background-color: #000;\r\n  background-image: none;\r\n}\r\n.stage-mode-theater .stage-scene::after { background: none; }\r\n.stage-mode-theater::before {\r\n  content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 28%; z-index: 0;\r\n  background: #000;\r\n}\r\n/* 全畫面模式：背景滿版、對話框疊在下方（與原版面一致） */\r\n.stage-mode-full .stage-scene { inset: 0; }\r\n.stage-topbar {\r\n  position: absolute; top: 0; left: 0; right: 0; z-index: 3;\r\n  display: flex; align-items: center; justify-content: space-between; gap: 0.857em;\r\n  padding: 0.857em 1.286em;\r\n}\r\n.stage-title { color: #fff; font-weight: 700; font-size: 0.929em; letter-spacing: 1px; text-shadow: 0 1px 0.429em rgba(0, 0, 0, 0.55); }\r\n.stage-topbar-actions { display: flex; align-items: center; gap: 0.571em; flex: none; }\r\n.stage-toggle {\r\n  background: rgba(255, 255, 255, 0.16); color: rgba(255, 255, 255, 0.88);\r\n  border: 1px solid rgba(255, 255, 255, 0.35);\r\n  border-radius: 0.571em; padding: 0.357em 0.857em; font: inherit; font-size: 0.857em; font-weight: 700;\r\n  cursor: pointer; white-space: nowrap; transition: all .15s;\r\n}\r\n.stage-toggle:hover { background: rgba(255, 255, 255, 0.28); color: #fff; }\r\n.stage-toggle.on { background: var(--accent); border-color: var(--accent); color: #fff; }\r\n.stage-mode-toggle { min-width: 7.143em; }\r\n.stage-close {\r\n  background: rgba(255, 255, 255, 0.16); color: #fff; border: 1px solid rgba(255, 255, 255, 0.35);\r\n  border-radius: 0.571em; padding: 0.357em 0.857em; font: inherit; font-size: 0.857em; cursor: pointer;\r\n}\r\n.stage-close:hover { background: rgba(255, 255, 255, 0.28); }\r\n/* 右側空間的前景去背立繪：高度滿畫面，腳底貼齊畫面底部，寬度依原始比例自動展開 */\r\n.stage-actor {\r\n  position: absolute; inset: 0; z-index: 1; pointer-events: none;\r\n  display: flex; align-items: flex-end; justify-content: flex-end;\r\n  padding: 0 0.429em 0 0;\r\n}\r\n.stage-actor-inner { height: 100%; display: flex; align-items: flex-end; justify-content: flex-end; }\r\n/* 劇院模式：事件圖 contain 置中，右方留黑底，立繪向右移讓人物落進黑底、少壓事件圖 */\r\n.stage-mode-theater .stage-actor-inner { transform: translateX(7em); }\r\n.stage-stand {\r\n  height: 100%; width: auto; max-width: none; object-fit: contain; object-position: right bottom;\r\n  transform-origin: center bottom; filter: drop-shadow(0 0.714em 1.857em rgba(0, 0, 0, 0.4));\r\n}\r\n.stage-stand-fallback {\r\n  width: 15.714em; height: 22.857em; border-radius: 1.143em; background: rgba(255, 255, 255, 0.12);\r\n  color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;\r\n}\r\n/* 對話框左方外側的去背大頭像：透明區可見後方背景圖，並套用與立繪相同的情緒動作 */\r\n.stage-avatar {\r\n  position: absolute; z-index: 2; pointer-events: none;\r\n  left: 0.857em; bottom: 1.714em; width: 11.429em; height: 16.571em;\r\n  display: flex; align-items: flex-end; justify-content: center;\r\n}\r\n.stage-avatar-img {\r\n  height: 100%; width: auto; max-width: 100%; object-fit: contain;\r\n  transform-origin: center bottom;\r\n  filter: drop-shadow(0 0.571em 1.143em rgba(0, 0, 0, 0.45));\r\n}\r\n.stage-avatar-fallback {\r\n  width: 100%; height: 70%; border-radius: 1.143em; background: rgba(255, 255, 255, 0.12);\r\n  color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700;\r\n}\r\n@keyframes stage-jump {\r\n  0% { transform: translateY(0); }\r\n  25% { transform: translateY(-2.571em); }\r\n  45% { transform: translateY(0); }\r\n  60% { transform: translateY(-1.143em); }\r\n  78% { transform: translateY(0); }\r\n  100% { transform: translateY(0); }\r\n}\r\n@keyframes stage-shake {\r\n  0%, 100% { transform: translateX(0) rotate(0); }\r\n  15% { transform: translateX(-0.714em) rotate(-1.5deg); }\r\n  30% { transform: translateX(0.643em) rotate(1.5deg); }\r\n  45% { transform: translateX(-0.571em) rotate(-1deg); }\r\n  60% { transform: translateX(0.5em) rotate(1deg); }\r\n  75% { transform: translateX(-0.286em); }\r\n  90% { transform: translateX(0.214em); }\r\n}\r\n@keyframes stage-bob {\r\n  0%, 100% { transform: translateY(0); }\r\n  30% { transform: translateY(-0.714em); }\r\n  50% { transform: translateY(0); }\r\n  70% { transform: translateY(-0.429em); }\r\n  85% { transform: translateY(0); }\r\n}\r\n@keyframes stage-nod {\r\n  0%, 100% { transform: translateY(0) scaleY(1); }\r\n  35% { transform: translateY(0.571em) scaleY(0.97); }\r\n  65% { transform: translateY(0) scaleY(1); }\r\n}\r\n@keyframes stage-sink {\r\n  0% { transform: translateY(0) scale(1); }\r\n  40% { transform: translateY(1.571em) scale(0.97); }\r\n  100% { transform: translateY(1.143em) scale(0.97); }\r\n}\r\n@keyframes stage-recoil {\r\n  0% { transform: translateX(0) scale(1) rotate(0); }\r\n  30% { transform: translateX(1.857em) scale(0.96) rotate(1.5deg); }\r\n  60% { transform: translateX(1em) scale(0.98) rotate(0.6deg); }\r\n  100% { transform: translateX(0) scale(1) rotate(0); }\r\n}\r\n@keyframes stage-leanin {\r\n  0% { transform: scale(1) translateY(0); }\r\n  45% { transform: scale(1.07) translateY(-0.714em); }\r\n  100% { transform: scale(1.03) translateY(-0.286em); }\r\n}\r\n@keyframes stage-sway {\r\n  0%, 100% { transform: rotate(0deg); }\r\n  25% { transform: rotate(-2.2deg); }\r\n  50% { transform: rotate(0deg); }\r\n  75% { transform: rotate(2.2deg); }\r\n}\r\n@keyframes stage-pop {\r\n  0% { transform: scale(1); }\r\n  35% { transform: scale(1.08); }\r\n  60% { transform: scale(0.98); }\r\n  100% { transform: scale(1); }\r\n}\r\n.stage-stand.motion-jump, .stage-avatar-img.motion-jump { animation: stage-jump .55s ease-out; }\r\n.stage-stand.motion-shake, .stage-avatar-img.motion-shake { animation: stage-shake .5s linear; }\r\n.stage-stand.motion-bob, .stage-avatar-img.motion-bob { animation: stage-bob .7s ease-in-out; }\r\n.stage-stand.motion-nod, .stage-avatar-img.motion-nod { animation: stage-nod .5s ease-in-out; }\r\n.stage-stand.motion-sink, .stage-avatar-img.motion-sink { animation: stage-sink .6s ease-out forwards; }\r\n.stage-stand.motion-recoil, .stage-avatar-img.motion-recoil { animation: stage-recoil .5s ease-out; }\r\n.stage-stand.motion-leanin, .stage-avatar-img.motion-leanin { animation: stage-leanin .55s ease-out forwards; }\r\n.stage-stand.motion-sway, .stage-avatar-img.motion-sway { animation: stage-sway .8s ease-in-out; }\r\n.stage-stand.motion-pop, .stage-avatar-img.motion-pop { animation: stage-pop .4s ease-out; }\r\n.stage-dialogue {\r\n  position: relative; z-index: 2; margin: 0 auto 1.714em; width: min(65.714em, calc(100% - 2.857em));\r\n  background: rgba(255, 252, 253, 0.96); border: 1px solid var(--line); border-radius: 1.143em;\r\n  padding: 1em 1.429em 1.143em; box-shadow: 0 1em 2.857em rgba(20, 10, 16, 0.35);\r\n  cursor: pointer; min-height: 10.571em; display: flex; flex-direction: column; gap: 0.429em;\r\n}\r\n.stage-namebar { display: flex; align-items: center; gap: 0.571em; flex-wrap: wrap; }\r\n.stage-speaker { font-size: 1.071em; font-weight: 700; color: var(--accent-deep); }\r\n.stage-speaker.narrator { color: var(--muted); }\r\n.stage-expr { font-size: 0.786em; background: var(--accent-soft); color: var(--accent-deep); padding: 1px 0.571em; border-radius: 0.429em; font-weight: 700; }\r\n.stage-sfx { font-size: 0.786em; color: var(--gold); }\r\n.stage-counter { margin-left: auto; font-size: 0.786em; color: var(--muted); }\r\n.stage-text { margin: 0.286em 0 0; font-size: 1.214em; line-height: 1.85; min-height: 4.571em; }\r\n/* 主角內心戲：與對白區隔的 privates 色調、斜體、左側細導線 */\r\n.stage-dialogue.inner-thought {\r\n  background: rgba(28, 22, 34, 0.86); border-color: rgba(232, 200, 214, 0.28);\r\n  border-left: 0.286em solid var(--accent); color: #f4e8ee;\r\n  box-shadow: 0 1em 2.857em rgba(10, 4, 12, 0.5);\r\n}\r\n.stage-dialogue.inner-thought .stage-speaker.inner-thought {\r\n  color: #f0b8cb; letter-spacing: 0.071em;\r\n  font-size: 0.929em; font-style: normal;\r\n}\r\n.stage-dialogue.inner-thought .stage-text.inner-thought {\r\n  font-style: italic; color: #f3e6ec; font-family: "Noto Serif TC", "Songti TC", Georgia, serif;\r\n  text-shadow: 0 1px 0.286em rgba(0, 0, 0, 0.45);\r\n}\r\n.stage-dialogue.inner-thought .stage-counter { color: rgba(244, 232, 238, 0.55); }\r\n.stage-caret { color: var(--accent); margin-left: 0.143em; animation: stage-blink .8s steps(2) infinite; }\r\n@keyframes stage-blink { 50% { opacity: 0; } }\r\n.stage-choice-panel {\r\n  position: relative; z-index: 2; margin: 0 auto 1.714em; width: min(48.571em, calc(100% - 2.857em));\r\n  display: flex; flex-direction: column; gap: 0.714em;\r\n}\r\n.stage-choice-prompt {\r\n  text-align: center; color: #fff; font-weight: 700; letter-spacing: 0.143em; font-size: 0.929em;\r\n  text-shadow: 0 1px 0.429em rgba(0, 0, 0, 0.55);\r\n}\r\n.stage-choice-list { display: flex; flex-direction: column; gap: 0.571em; }\r\n.stage-choice-btn {\r\n  display: flex; align-items: center; justify-content: space-between; gap: 0.857em; text-align: left;\r\n  font: inherit; font-weight: 700; font-size: 1em; padding: 0.857em 1.143em; border-radius: 0.857em; cursor: pointer;\r\n  background: rgba(255, 252, 253, 0.94); color: var(--ink); border: 0.143em solid transparent;\r\n  box-shadow: 0 0.429em 1.286em rgba(20, 10, 16, 0.28); transition: all .12s;\r\n}\r\n.stage-choice-btn:hover:not(.locked) { border-color: var(--accent); }\r\n.stage-choice-btn.selected { border-color: var(--accent); background: #fff; color: var(--accent-deep); transform: translateX(0.286em); }\r\n.stage-choice-btn.locked { opacity: .55; cursor: not-allowed; }\r\n.stage-choice-lock { font-size: 0.786em; font-weight: 600; color: var(--muted); }\r\n.stage-footer {\r\n  position: absolute; bottom: 0.429em; left: 0; right: 0; z-index: 3; text-align: center;\r\n  font-size: 0.786em; color: rgba(255, 255, 255, 0.78); pointer-events: none;\r\n}\r\n\r\n/* 導覽列底部：自動記憶狀態與返回標題 */\r\n.nav-spacer { flex: 1; min-height: 0; }\r\n.nav-save-badge {\r\n  text-align: center; font-size: 0.75em; font-weight: 700; color: var(--accent-deep);\r\n  background: rgba(255, 251, 252, 0.86); border: 1px solid rgba(255, 255, 255, 0.7);\r\n  border-radius: 0.571em; padding: 0.286em 0.357em;\r\n  box-shadow: 0 0.143em 0.429em rgba(20, 10, 16, 0.14);\r\n}\r\n.nav-title-btn { color: var(--accent-deep); }\r\n\r\n/* 標題頁 */\r\n.title-bg { background-color: #2a1d26; }\r\n.title-bg::after {\r\n  background: linear-gradient(180deg, rgba(22, 12, 20, 0.5) 0%, rgba(22, 12, 20, 0.24) 45%, rgba(22, 12, 20, 0.62) 100%);\r\n}\r\n.title-overlay {\r\n  position: absolute; inset: 0; z-index: 10;\r\n  display: flex; flex-direction: column; align-items: center; justify-content: center;\r\n  padding: 2.857em 3.429em; gap: 2.143em;\r\n}\r\n.title-hero { text-align: center; color: #fff; text-shadow: 0 0.143em 0.714em rgba(0, 0, 0, 0.75); }\r\n.title-kicker { font-size: 0.929em; letter-spacing: 0.429em; color: #f7dfe8; font-weight: 700; }\r\n.title-main {\r\n  margin: 0.214em 0 0; font-size: 4em; font-weight: 700; letter-spacing: 0.171em;\r\n  line-height: 1.15; color: #fff;\r\n}\r\n.title-rule {\r\n  width: 12.857em; height: 0.143em; margin: 0.571em auto 0;\r\n  background: linear-gradient(90deg, transparent, #f2b9cc, transparent);\r\n}\r\n.title-tagline {\r\n  display: inline-block; margin: 0.571em 0 0; font-size: 0.929em; font-weight: 600;\r\n  color: #fff; letter-spacing: 0.071em; padding: 0.214em 1.143em; border-radius: 71.357em;\r\n  background: rgba(22, 12, 20, 0.42);\r\n}\r\n.title-panel {\r\n  width: min(37.143em, 100%);\r\n  background-color: rgba(255, 251, 252, 0.94);\r\n  background-image: var(--tex-panel, none);\r\n  background-size: 14.286em 14.286em;\r\n  background-repeat: repeat;\r\n  border: 1px solid rgba(255, 255, 255, 0.8); border-radius: 1.143em;\r\n  padding: 1.143em 1.429em 1.286em;\r\n  box-shadow: 0 1.143em 3.429em rgba(20, 10, 16, 0.38);\r\n  display: flex; flex-direction: column; gap: 0.714em;\r\n}\r\n.title-panel-head {\r\n  display: flex; align-items: center; justify-content: space-between;\r\n  border-bottom: 1px solid var(--line); padding-bottom: 0.571em;\r\n}\r\n.title-panel-head h2 { margin: 0; font-size: 1.143em; color: var(--accent-deep); letter-spacing: 0.071em; }\r\n.title-menu { display: flex; flex-direction: column; gap: 0.571em; }\r\n.title-btn {\r\n  display: flex; align-items: center; gap: 0.857em;\r\n  width: 100%; padding: 0.786em 1.143em; border-radius: 0.786em;\r\n  background-color: #fff; border: 1px solid var(--line); color: var(--ink);\r\n  font: inherit; font-size: 1.071em; font-weight: 700; letter-spacing: 0.071em;\r\n  cursor: pointer; text-align: left; transition: all .15s;\r\n}\r\n.title-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); color: var(--accent-deep); }\r\n.title-btn:disabled { opacity: .48; cursor: not-allowed; }\r\n.title-btn-glyph { font-size: 1.143em; color: var(--accent); width: 1.429em; text-align: center; }\r\n.title-hint { font-size: 0.857em; color: var(--muted); line-height: 1.5; }\r\n.title-slot-list { display: flex; flex-direction: column; gap: 0.571em; }\r\n.title-slot {\r\n  display: flex; align-items: center; gap: 0.857em; width: 100%;\r\n  padding: 0.714em 1em; border-radius: 0.786em; text-align: left;\r\n  background: var(--surface-alt); border: 1px solid var(--line); color: var(--ink);\r\n  font: inherit; cursor: pointer; transition: all .15s;\r\n}\r\n.title-slot.filled { background: #fff; }\r\n.title-slot:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }\r\n.title-slot:disabled { opacity: .5; cursor: not-allowed; }\r\n.title-slot-num {\r\n  flex: none; font-weight: 700; color: var(--accent-deep); font-size: 0.929em;\r\n  padding: 0.286em 0.643em; border-radius: 0.571em; background: var(--accent-soft);\r\n}\r\n.title-slot-info { min-width: 0; display: flex; flex-direction: column; gap: 0.143em; }\r\n.title-slot-summary { font-size: 0.857em; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r\n.title-slot-time { font-size: 0.75em; color: var(--muted); }\r\n.title-slot-info.empty { font-size: 0.857em; color: var(--muted); }\r\n.title-message {\r\n  background: rgba(201, 86, 86, 0.94); color: #fff; font-size: 0.929em; font-weight: 700;\r\n  padding: 0.571em 1.143em; border-radius: 0.714em;\r\n  box-shadow: 0 0.429em 1.143em rgba(0, 0, 0, 0.3);\r\n}\r\n.title-footer {\r\n  position: absolute; bottom: 1.429em; left: 0; right: 0; text-align: center;\r\n  font-size: 0.786em; color: rgba(255, 255, 255, 0.8); text-shadow: 0 1px 0.429em rgba(0, 0, 0, 0.5);\r\n}\r\n';
var $elm$virtual_dom$VirtualDom$text = _VirtualDom_text;
var $elm$html$Html$text = $elm$virtual_dom$VirtualDom$text;
var $author$project$Main$frameBackgroundUrl = function (model) {
	var _v0 = model.e;
	if (_v0.$ === 1) {
		var locationId = _v0.a;
		return A2($author$project$Domain$ImageManifest$sceneUrl, model.n, locationId);
	} else {
		var sceneId = function () {
			var _v1 = model.l;
			switch (_v1) {
				case 0:
					return 'loc_home';
				case 1:
					return 'loc_cafe';
				case 2:
					return 'loc_park';
				case 3:
					return 'loc_mall';
				case 4:
					return 'loc_gym';
				default:
					return 'loc_library';
			}
		}();
		return A2($author$project$Domain$ImageManifest$sceneUrl, model.n, sceneId);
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
var $author$project$Contract$ViewModel$currentLocationOf = F2(
	function (state, heroineId) {
		return A2(
			$elm$core$Maybe$map,
			function (location) {
				return {dw: location.c, co: location.co};
			},
			$elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function (location) {
						return A2(
							$elm$core$List$any,
							function (h) {
								return _Utils_eq(h.c, heroineId);
							},
							A2($author$project$Domain$Engine$heroineAtLocation, state, location.c));
					},
					$elm$core$Dict$values(state.dx))));
	});
var $author$project$Contract$ViewModel$intelCategoryLabel = function (category) {
	switch (category) {
		case 0:
			return '作息線索';
		case 1:
			return '送禮喜好';
		case 2:
			return '心防與地雷';
		case 3:
			return '真名';
		default:
			return '印象稱呼';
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
							aR: $author$project$Contract$ViewModel$intelCategoryLabel(intel.as),
							c: intel.c,
							a9: intel.a9
						};
					},
					A2($elm$core$Dict$get, id, state.cf));
			},
			$elm$core$Set$toList(heroine.cX));
		var statusIs = F2(
			function (id, targetStatus) {
				var _v0 = A2($elm$core$Dict$get, id, state.aj);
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
			bc: heroine.bc,
			b_: A2($author$project$Contract$ViewModel$currentLocationOf, state, heroine.c),
			b6: A2(statusIs, heroine.dm, 2),
			ak: heroine.c,
			cd: A2(statusIs, heroine.ds, 2),
			co: A2($author$project$Domain$Engine$displayName, state, heroine),
			dR: heroine.dR,
			cW: unlocked,
			cY: A2($author$project$Domain$Engine$hasNegativeFlag, state, heroine.c)
		};
	});
var $author$project$Contract$ViewModel$getEndingResult = function (state) {
	var profileById = function (id) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Contract$ViewModel$toHeroineProfileVM(state),
			A2($elm$core$Dict$get, id, state.cb));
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
		state.dg);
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
	var player = state.dF;
	var clock = state.at;
	return {
		ax: clock.ax,
		bi: clock.bi,
		bl: clock.bl,
		aC: clock.aC,
		aD: player.aD,
		a1: player.a1,
		aH: clock.aH,
		cK: $author$project$Domain$Engine$slotLabel(clock.aH),
		an: player.an,
		ao: player.ao,
		aN: clock.aN,
		c_: $author$project$Domain$Engine$weatherLabel(clock.aN)
	};
};
var $author$project$Contract$ViewModel$itemName = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			itemId,
			A2($elm$core$Dict$get, itemId, state.ci));
	});
var $author$project$Contract$ViewModel$getLastEventSettlement = function (state) {
	return A2(
		$elm$core$Maybe$map,
		function (s) {
			return {
				bg: A2(
					$elm$core$List$map,
					$author$project$Contract$ViewModel$itemName(state),
					s.bg),
				ai: s.ai,
				bx: s.bx,
				T: s.T,
				cU: s.cU,
				bH: s.bH
			};
		},
		state.dv);
};
var $elm$virtual_dom$VirtualDom$style = _VirtualDom_style;
var $elm$html$Html$Attributes$style = $elm$virtual_dom$VirtualDom$style;
var $elm$virtual_dom$VirtualDom$attribute = F2(
	function (key, value) {
		return A2(
			_VirtualDom_attribute,
			_VirtualDom_noOnOrFormAction(key),
			_VirtualDom_noJavaScriptOrHtmlUri(value));
	});
var $elm$html$Html$Attributes$attribute = $elm$virtual_dom$VirtualDom$attribute;
var $author$project$Domain$ImageManifest$textureUrl = F2(
	function (manifest, textureId) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Domain$ImageManifest$assetUrl,
			A2($elm$core$Dict$get, textureId, manifest.ba));
	});
var $author$project$Main$textureStyle = function (images) {
	var texVar = F3(
		function (name, texId, wash) {
			var _v0 = A2($author$project$Domain$ImageManifest$textureUrl, images, texId);
			if (!_v0.$) {
				var url = _v0.a;
				var value = $elm$core$String$isEmpty(wash) ? ('url(\'' + (url + '\')')) : (wash + (', url(\'' + (url + '\')')));
				return _List_fromArray(
					['--' + (name + (': ' + value))]);
			} else {
				return _List_Nil;
			}
		});
	var declarations = _Utils_ap(
		A3(texVar, 'tex-panel', 'tex_panel', 'linear-gradient(rgba(255,252,253,0.62), rgba(255,252,253,0.62))'),
		_Utils_ap(
			A3(texVar, 'tex-button', 'tex_button', ''),
			A3(texVar, 'tex-card', 'tex_card', 'linear-gradient(rgba(255,255,255,0.72), rgba(255,255,255,0.72))')));
	return $elm$core$List$isEmpty(declarations) ? _List_Nil : _List_fromArray(
		[
			A2(
			$elm$html$Html$Attributes$attribute,
			'style',
			A2($elm$core$String$join, '; ', declarations))
		]);
};
var $author$project$Contract$ViewModel$getHeroineProfiles = function (state) {
	return A2(
		$elm$core$List$map,
		$author$project$Contract$ViewModel$toHeroineProfileVM(state),
		A2(
			$elm$core$List$filter,
			function (h) {
				return A2($author$project$Domain$Engine$isHeroineUnlocked, state, h.c);
			},
			$elm$core$Dict$values(state.cb)));
};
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
					A2($elm$core$Dict$get, itemId, state.b0));
				var name = A2(
					$elm$core$Maybe$withDefault,
					itemId,
					A2($elm$core$Dict$get, itemId, state.ci));
				var mItem = $elm$core$List$head(
					A2(
						$elm$core$List$filter,
						function (i) {
							return _Utils_eq(i.Q, itemId);
						},
						A2(
							$elm$core$List$concatMap,
							function (l) {
								return l.aG;
							},
							$elm$core$Dict$values(state.dx))));
				var isSupply = A2(
					$elm$core$Maybe$withDefault,
					false,
					A2(
						$elm$core$Maybe$map,
						function (i) {
							return !_Utils_eq(i.cL, $elm$core$Maybe$Nothing);
						},
						mItem));
				var description = A2(
					$elm$core$Maybe$withDefault,
					'',
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.m;
						},
						mItem));
				var _v1 = _Utils_Tuple2(
					mItem,
					A2(
						$elm$core$Maybe$andThen,
						function ($) {
							return $.cL;
						},
						mItem));
				if ((!_v1.a.$) && (!_v1.b.$)) {
					var item = _v1.a.a;
					var restore = _v1.b.a;
					var limitOk = function () {
						var _v2 = item.aw;
						if (_v2.$ === 1) {
							return true;
						} else {
							var limit = _v2.a;
							return _Utils_cmp(used, limit) < 0;
						}
					}();
					var reason = (!limitOk) ? $elm$core$Maybe$Just('今日已達上限') : ((_Utils_cmp(state.dF.an, state.dF.aD) > -1) ? $elm$core$Maybe$Just('體力已滿') : $elm$core$Maybe$Nothing);
					var canUse = limitOk && (_Utils_cmp(state.dF.an, state.dF.aD) < 0);
					return $elm$core$Maybe$Just(
						{
							be: canUse,
							m: description + ('（使用回復 ' + ($elm$core$String$fromInt(restore) + ' 體力）')),
							V: reason,
							bm: isSupply,
							Q: itemId,
							co: name,
							bv: quantity
						});
				} else {
					return $elm$core$Maybe$Just(
						{be: false, m: description, V: $elm$core$Maybe$Nothing, bm: isSupply, Q: itemId, co: name, bv: quantity});
				}
			}
		},
		$elm$core$Dict$toList(state.dF.cg));
};
var $author$project$Contract$ViewModel$actionVM = F2(
	function (state, action) {
		var enoughStamina = _Utils_cmp(
			state.dF.an,
			A2($elm$core$Basics$max, 0, -action.T)) > -1;
		var reason = enoughStamina ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			'體力不足，需要 ' + ($elm$core$String$fromInt(-action.T) + ' 點'));
		return {aq: action.c, bT: enoughStamina, bh: action.bh, V: reason, aA: action.aA, bq: action.bq, T: action.T, bD: action.bD};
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
			A2($elm$core$Dict$get, item.Q, state.b0));
		var limitOk = function () {
			var _v0 = item.aw;
			if (_v0.$ === 1) {
				return true;
			} else {
				var limit = _v0.a;
				return _Utils_cmp(used, limit) < 0;
			}
		}();
		var canBuy = _Utils_cmp(state.dF.a1, item.a4) > -1;
		return {
			bS: canBuy,
			as: item.as,
			aR: $author$project$Contract$ViewModel$shopCategoryLabel(item.as),
			aw: item.aw,
			b1: used,
			m: item.m,
			V: canBuy ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just('金錢不足'),
			Q: item.Q,
			co: item.co,
			a4: item.a4
		};
	});
var $author$project$Contract$ViewModel$getShopItems = F2(
	function (state, locationId) {
		var _v0 = A2($elm$core$Dict$get, locationId, state.dx);
		if (_v0.$ === 1) {
			return _List_Nil;
		} else {
			var location = _v0.a;
			return A2(
				$elm$core$List$map,
				$author$project$Contract$ViewModel$shopItemVM(state),
				location.aG);
		}
	});
var $author$project$Domain$Types$eventTypeOf = function (ev) {
	return $author$project$Domain$Types$baseOf(ev).ay;
};
var $author$project$Domain$Engine$isTriggerableAt = F3(
	function (state, locationId, ev) {
		if ($author$project$Domain$Types$statusOf(ev) !== 1) {
			return false;
		} else {
			if (!ev.$) {
				var p = ev.a;
				var tw = p.ad;
				var minDayOk = function () {
					var _v2 = tw.cl;
					if (_v2.$ === 1) {
						return true;
					} else {
						var d = _v2.a;
						return _Utils_cmp(state.at.ax, d) > -1;
					}
				}();
				var maxDayOk = function () {
					var _v1 = tw.aC;
					if (_v1.$ === 1) {
						return true;
					} else {
						var d = _v1.a;
						return _Utils_cmp(state.at.ax, d) < 1;
					}
				}();
				return _Utils_eq(p.dw, locationId) && (A2($elm$core$List$member, state.at.aH, tw.aO) && (($elm$core$List$isEmpty(tw.aP) || A2($elm$core$List$member, state.at.aN, tw.aP)) && (minDayOk && maxDayOk)));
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
					B: $author$project$Domain$Types$eventIdOf(ev),
					ay: $author$project$Domain$Types$eventTypeOf(ev),
					cF: A2(
						$elm$core$List$map,
						function (t) {
							return {
								B: $author$project$Domain$Types$eventIdOf(t),
								bG: A2(
									$author$project$Domain$Engine$resolveText,
									state,
									$author$project$Domain$Types$baseOf(t).bG)
							};
						},
						A2($author$project$Domain$Engine$pendingRevokes, state, ev)),
					bG: A2(
						$author$project$Domain$Engine$resolveText,
						state,
						$author$project$Domain$Types$baseOf(ev).bG)
				};
			},
			A2(
				$elm$core$List$filter,
				function (ev) {
					return _Utils_eq(
						$author$project$Domain$Types$heroineIdOf(ev),
						heroine.c) && A3($author$project$Domain$Engine$isTriggerableAt, state, locationId, ev);
				},
				$elm$core$Dict$values(state.aj)));
		return {
			ak: heroine.c,
			co: A2($author$project$Domain$Engine$displayName, state, heroine),
			cS: triggerable,
			dR: heroine.dR
		};
	});
var $author$project$Contract$ViewModel$getLocationDetail = F2(
	function (state, locationId) {
		var location = A2($elm$core$Dict$get, locationId, state.dx);
		var name = A2(
			$elm$core$Maybe$withDefault,
			locationId,
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.co;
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
						return $.bL;
					},
					location)));
		return {
			bJ: actions,
			dw: locationId,
			cj: name,
			a3: heroines,
			aG: A2($author$project$Contract$ViewModel$getShopItems, state, locationId)
		};
	});
var $author$project$Contract$ViewModel$getMapLocations = function (state) {
	return A2(
		$elm$core$List$map,
		function (location) {
			var presentHeroines = A2($author$project$Domain$Engine$heroineAtLocation, state, location.c);
			var count = $elm$core$List$length(
				A2(
					$elm$core$List$filter,
					function (ev) {
						return A3($author$project$Domain$Engine$isTriggerableAt, state, location.c, ev) && A2(
							$elm$core$List$member,
							$author$project$Domain$Types$heroineIdOf(ev),
							A2(
								$elm$core$List$map,
								function ($) {
									return $.c;
								},
								presentHeroines));
					},
					$elm$core$Dict$values(state.aj)));
			return {
				b9: !$elm$core$List$isEmpty(location.aG),
				dw: location.c,
				co: location.co,
				a3: A2(
					$elm$core$List$map,
					function (h) {
						return {
							ak: h.c,
							co: A2($author$project$Domain$Engine$displayName, state, h),
							cV: A2($author$project$Domain$Engine$isHeroineUnlocked, state, h.c)
						};
					},
					presentHeroines),
				cR: count
			};
		},
		$elm$core$Dict$values(state.dx));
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
		bo: state.b7.bo,
		bA: A2(
			$elm$core$List$map,
			function (slot) {
				var visibleId = A2(
					$elm$core$Maybe$andThen,
					function (id) {
						return A2($author$project$Domain$Engine$isHeroineUnlocked, state, id) ? $elm$core$Maybe$Just(id) : $elm$core$Maybe$Nothing;
					},
					slot.ak);
				return {
					bU: !slot.aT,
					aT: slot.aT,
					ak: visibleId,
					aW: A2(
						$elm$core$Maybe$andThen,
						function (id) {
							return A2(
								$elm$core$Maybe$map,
								$author$project$Domain$Engine$displayName(state),
								A2($elm$core$Dict$get, id, state.cb));
						},
						visibleId),
					bz: slot.bz
				};
			},
			state.b7.bA)
	};
};
var $author$project$Contract$ViewModel$describeStat = F2(
	function (label, value) {
		return label + (' >= ' + $elm$core$String$fromInt(value));
	});
var $author$project$Contract$ViewModel$isWindowActiveNow = F2(
	function (state, tw) {
		var weatherOk = $elm$core$List$isEmpty(tw.aP) || A2($elm$core$List$member, state.at.aN, tw.aP);
		var slotOk = $elm$core$List$isEmpty(tw.aO) || A2($elm$core$List$member, state.at.aH, tw.aO);
		var dayOkMin = function () {
			var _v1 = tw.cl;
			if (_v1.$ === 1) {
				return true;
			} else {
				var d = _v1.a;
				return _Utils_cmp(state.at.ax, d) > -1;
			}
		}();
		var dayOkMax = function () {
			var _v0 = tw.aC;
			if (_v0.$ === 1) {
				return true;
			} else {
				var d = _v0.a;
				return _Utils_cmp(state.at.ax, d) < 1;
			}
		}();
		return dayOkMin && (dayOkMax && (slotOk && weatherOk));
	});
var $author$project$Contract$ViewModel$itemQuantity = F2(
	function (state, itemId) {
		return A2(
			$elm$core$Maybe$withDefault,
			0,
			A2($elm$core$Dict$get, itemId, state.dF.cg));
	});
var $author$project$Contract$ViewModel$timeWindowHint = function (ev) {
	if (ev.$ === 1) {
		return $elm$core$Maybe$Nothing;
	} else {
		var p = ev.a;
		var weatherPart = $elm$core$List$isEmpty(p.ad.aP) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			A2(
				$elm$core$String$join,
				'／',
				A2($elm$core$List$map, $author$project$Domain$Engine$weatherLabel, p.ad.aP)));
		var slotPart = $elm$core$List$isEmpty(p.ad.aO) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
			A2(
				$elm$core$String$join,
				'／',
				A2($elm$core$List$map, $author$project$Domain$Engine$slotLabel, p.ad.aO)));
		var dayPart = function () {
			var _v1 = _Utils_Tuple2(p.ad.cl, p.ad.aC);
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
							m: '時間窗口：' + hint,
							J: A2($author$project$Contract$ViewModel$isWindowActiveNow, state, p.ad)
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
						m: A2($author$project$Contract$ViewModel$describeStat, label, required),
						J: _Utils_cmp(current, required) > -1
					}) : $elm$core$Maybe$Nothing;
			},
			_List_fromArray(
				[
					_Utils_Tuple3('知性', pre.bw.bk, state.dF.ao.bk),
					_Utils_Tuple3('體格', pre.bw.bt, state.dF.ao.bt),
					_Utils_Tuple3('魅力', pre.bw.bf, state.dF.ao.bf)
				]));
		var itemConds = A2(
			$elm$core$List$map,
			function (id) {
				return {
					m: '持有道具：' + A2($author$project$Contract$ViewModel$itemName, state, id),
					J: A2($author$project$Contract$ViewModel$itemQuantity, state, id) > 0
				};
			},
			pre.dI);
		var heroine = A2(
			$elm$core$Dict$get,
			$author$project$Domain$Types$heroineIdOf(ev),
			state.cb);
		var intelConds = A2(
			$elm$core$List$map,
			function (id) {
				var owned = function () {
					if (heroine.$ === 1) {
						return false;
					} else {
						var h = heroine.a;
						return A2($elm$core$Set$member, id, h.cX);
					}
				}();
				var intel = A2($elm$core$Dict$get, id, state.cf);
				var summary = A2(
					$elm$core$Maybe$withDefault,
					id,
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.a9;
						},
						intel));
				return {m: '情報：' + summary, J: owned};
			},
			pre.dH);
		var trustCond = function () {
			var _v0 = _Utils_Tuple2(heroine, pre.dy);
			if ((!_v0.a.$) && (!_v0.b.$)) {
				var h = _v0.a.a;
				var minTrust = _v0.b.a;
				return _List_fromArray(
					[
						{
						m: '信任度 >= ' + $elm$core$String$fromInt(minTrust),
						J: _Utils_cmp(h.dR, minTrust) > -1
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
					m: '劇情旗標：' + flag,
					J: A2($elm$core$Set$member, flag, state.dF.dn)
				};
			},
			pre.cD);
		var eventConds = A2(
			$elm$core$List$map,
			function (id) {
				var target = A2($elm$core$Dict$get, id, state.aj);
				var title = A2(
					$elm$core$Maybe$withDefault,
					id,
					A2(
						$elm$core$Maybe$map,
						A2(
							$elm$core$Basics$composeR,
							$author$project$Domain$Types$baseOf,
							A2(
								$elm$core$Basics$composeR,
								function ($) {
									return $.bG;
								},
								$author$project$Domain$Engine$resolveText(state))),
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
				return {m: '完成事件：' + title, J: done};
			},
			pre.di);
		var actionCountConds = A2(
			$elm$core$List$map,
			function (r) {
				var locName = A2(
					$elm$core$Maybe$withDefault,
					r.dw,
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.co;
						},
						A2($elm$core$Dict$get, r.dw, state.dx)));
				var current = A2(
					$elm$core$Maybe$withDefault,
					0,
					A2(
						$elm$core$Dict$get,
						A2($author$project$Domain$Types$actionCountKey, r.dw, r.aq),
						state.c3));
				var actionName = A2(
					$elm$core$Maybe$withDefault,
					r.aq,
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.aA;
						},
						$elm$core$List$head(
							A2(
								$elm$core$List$filter,
								function (a) {
									return _Utils_eq(a.c, r.aq);
								},
								A2(
									$elm$core$Maybe$withDefault,
									_List_Nil,
									A2(
										$elm$core$Maybe$map,
										function ($) {
											return $.bL;
										},
										A2($elm$core$Dict$get, r.dw, state.dx)))))));
				return {
					m: '常駐行動：' + (locName + ('・' + (actionName + (' 執行 > ' + ($elm$core$String$fromInt(r.ck - 1) + (' 次（目前 ' + ($elm$core$String$fromInt(current) + '）'))))))),
					J: _Utils_cmp(current, r.ck) > -1
				};
			},
			pre.dG);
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
							_Utils_ap(
								eventConds,
								_Utils_ap(actionCountConds, windowConds)))))));
	});
var $author$project$Contract$ViewModel$getHeroineFocusList = F2(
	function (state, heroineId) {
		var heroine = A2($elm$core$Dict$get, heroineId, state.cb);
		var name = A2(
			$elm$core$Maybe$withDefault,
			heroineId,
			A2(
				$elm$core$Maybe$map,
				$author$project$Domain$Engine$displayName(state),
				heroine));
		var trust = A2(
			$elm$core$Maybe$withDefault,
			0,
			A2(
				$elm$core$Maybe$map,
				function ($) {
					return $.dR;
				},
				heroine));
		var hasNeg = A2($author$project$Domain$Engine$hasNegativeFlag, state, heroineId);
		var potential = A2(
			$elm$core$List$map,
			function (ev) {
				var base = $author$project$Domain$Types$baseOf(ev);
				return {
					bY: A2($author$project$Contract$ViewModel$conditionsForEvent, state, ev),
					b2: A2(
						$author$project$Domain$Engine$resolveText,
						state,
						(!base.a8) ? base.dr : base.bG),
					B: base.c,
					ay: base.ay,
					a8: base.a8,
					cQ: $author$project$Contract$ViewModel$timeWindowHint(ev)
				};
			},
			A2(
				$elm$core$List$filter,
				function (ev) {
					var base = $author$project$Domain$Types$baseOf(ev);
					return !(base.dq && (!hasNeg));
				},
				A2(
					$elm$core$List$filter,
					A2(
						$elm$core$Basics$composeR,
						$author$project$Domain$Types$heroineIdOf,
						$elm$core$Basics$eq(heroineId)),
					$elm$core$Dict$values(state.aj))));
		return {ak: heroineId, aW: name, cv: potential, dR: trust};
	});
var $elm$html$Html$span = _VirtualDom_node('span');
var $author$project$Main$SwitchFocus = F2(
	function (a, b) {
		return {$: 8, a: a, b: b};
	});
var $elm$html$Html$button = _VirtualDom_node('button');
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
									'欄位 ' + $elm$core$String$fromInt(slot.bz + 1))
								])),
							function () {
							var _v0 = slot.aW;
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
									'badge ' + (slot.bU ? 'badge-ready' : 'badge-cool'))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									slot.bU ? '可切換' : ('冷卻 ' + ($elm$core$String$fromInt(slot.aT) + ' 格')))
								]))
						])),
					slot.bU ? A2(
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
											$elm$core$Maybe$Just(p.ak),
											slot.ak)),
										$elm$html$Html$Events$onClick(
										A2($author$project$Main$SwitchFocus, slot.bz, p.ak))
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('切換 → ' + p.co)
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
								'badge ' + $author$project$Main$badgeForType(ev.ay))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								$author$project$Contract$ViewModel$eventTypeLabel(ev.ay))
							])),
						A2(
						$elm$html$Html$strong,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(ev.b2)
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class(
								'status-tag status-' + $author$project$Main$statusClass(ev.a8))
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								$author$project$Contract$ViewModel$eventStatusLabel(ev.a8))
							]))
					])),
				function () {
				var _v0 = ev.cQ;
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
				$elm$core$List$isEmpty(ev.bY) ? $elm$html$Html$text('') : A2(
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
											_Utils_Tuple2('met', c.J),
											_Utils_Tuple2('unmet', !c.J)
										]))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									_Utils_ap(
										c.J ? '✓ ' : '○ ',
										c.m))
								]));
					},
					ev.bY))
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
								$elm$html$Html$text(detail.aW + '・潛在事件')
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
								'信任 ' + $elm$core$String$fromInt(detail.dR))
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('stack-sm')
					]),
				A2($elm$core$List$map, $author$project$Main$viewPotentialEvent, detail.cv))
			]));
};
var $author$project$Main$viewFocus = function (state) {
	var profiles = $author$project$Contract$ViewModel$getHeroineProfiles(state);
	var overview = $author$project$Contract$ViewModel$getFocusOverview(state);
	var focusedIds = $author$project$Main$dedupe(
		A2(
			$elm$core$List$filterMap,
			function ($) {
				return $.ak;
			},
			overview.bA));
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
								$elm$html$Html$text('僅列出已解鎖角色；切換瞬間生效並重置 6 格冷卻，每次消耗 1 格時間的行動使冷卻 -1')
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-scroll')
					]),
				_List_fromArray(
					[
						$elm$core$List$isEmpty(profiles) ? A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('card empty-note')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('尚無已解鎖的角色；完成某角色的第一個事件後，才會解鎖並顯示於此。')
							])) : $elm$html$Html$text(''),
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
							overview.bA)),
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
					]))
			]));
};
var $author$project$Main$UseSupplyItem = function (a) {
	return {$: 7, a: a};
};
var $author$project$Domain$ImageManifest$itemUrl = F2(
	function (manifest, itemId) {
		return A2(
			$elm$core$Maybe$map,
			$author$project$Domain$ImageManifest$assetUrl,
			A2($elm$core$Dict$get, itemId, manifest.aZ));
	});
var $author$project$Main$viewItemArt = F2(
	function (images, itemId) {
		var _v0 = A2($author$project$Domain$ImageManifest$itemUrl, images, itemId);
		if (!_v0.$) {
			var url = _v0.a;
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('item-card-art'),
						A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
					]),
				_List_Nil);
		} else {
			return A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('item-card-art item-card-art-fallback')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text('✦')
					]));
		}
	});
var $author$project$Main$viewInventoryItem = F2(
	function (images, item) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card item-card')
				]),
			_List_fromArray(
				[
					A2($author$project$Main$viewItemArt, images, item.Q),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('item-card-body')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('item-card-title')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(item.co),
									A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('qty-tag')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											'×' + $elm$core$String$fromInt(item.bv))
										]))
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('item-card-desc')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(item.m)
								])),
							function () {
							var _v0 = item.V;
							if (!_v0.$) {
								var reason = _v0.a;
								return A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('item-card-warn')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(reason)
										]));
							} else {
								return $elm$html$Html$text('');
							}
						}(),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('item-card-action')
								]),
							_List_fromArray(
								[
									item.bm ? A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('btn btn-outline btn-sm'),
											$elm$html$Html$Attributes$disabled(!item.be),
											$elm$html$Html$Events$onClick(
											$author$project$Main$UseSupplyItem(item.Q))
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
								]))
						]))
				]));
	});
var $author$project$Main$viewInventory = F2(
	function (images, items) {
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
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel-scroll')
						]),
					_List_fromArray(
						[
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
									$elm$html$Html$Attributes$class('item-grid')
								]),
							A2(
								$elm$core$List$map,
								$author$project$Main$viewInventoryItem(images),
								items))
						]))
				]));
	});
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
				_Utils_Tuple2('知性', stats.bk),
				_Utils_Tuple2('體格', stats.bt),
				_Utils_Tuple2('魅力', stats.bf)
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
						(!(!action.T)) ? $elm$core$Maybe$Just(
						'體力 ' + $author$project$Main$signed(action.T)) : $elm$core$Maybe$Nothing,
						(!(!action.bq)) ? $elm$core$Maybe$Just(
						'金錢 +' + $elm$core$String$fromInt(action.bq)) : $elm$core$Maybe$Nothing,
						$author$project$Main$statSummary(action.bD)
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
									$elm$html$Html$text(action.aA)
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
							var _v0 = action.V;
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
							$elm$html$Html$Attributes$disabled(!action.bT),
							$elm$html$Html$Events$onClick(
							A2($author$project$Main$ExecuteAction, locationId, action.aq))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('執行')
						]))
				]));
	});
var $elm$html$Html$Attributes$alt = $elm$html$Html$Attributes$stringProperty('alt');
var $elm$html$Html$img = _VirtualDom_node('img');
var $elm$html$Html$Attributes$src = function (url) {
	return A2(
		$elm$html$Html$Attributes$stringProperty,
		'src',
		_VirtualDom_noJavaScriptOrHtmlUri(url));
};
var $author$project$Main$viewDetailStand = F2(
	function (images, heroine) {
		var _v0 = A2($author$project$Domain$ImageManifest$standUrl, images, heroine.ak);
		if (!_v0.$) {
			var url = _v0.a;
			return A2(
				$elm$html$Html$img,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('detail-hero-stand'),
						$elm$html$Html$Attributes$src(url),
						$elm$html$Html$Attributes$alt(heroine.co)
					]),
				_List_Nil);
		} else {
			return $elm$html$Html$text('');
		}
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
									'badge ' + $author$project$Main$badgeForType(ev.ay))
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									$author$project$Contract$ViewModel$eventTypeLabel(ev.ay))
								])),
							A2(
							$elm$html$Html$strong,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text(ev.bG)
								]))
						])),
					$elm$core$List$isEmpty(ev.cF) ? $elm$html$Html$text('') : A2(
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
										return $.bG;
									},
									ev.cF)))
						])),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('btn btn-romance btn-sm'),
							$elm$html$Html$Events$onClick(
							$author$project$Main$StartEvent(ev.B))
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
								$elm$html$Html$text(present.co)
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
								'信任 ' + $elm$core$String$fromInt(present.dR))
							]))
					])),
				$elm$core$List$isEmpty(present.cS) ? A2(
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
					$author$project$Main$viewTriggerableEvent(present.ak),
					present.cS))
			]));
};
var $author$project$Main$BuyItem = F2(
	function (a, b) {
		return {$: 6, a: a, b: b};
	});
var $author$project$Main$viewShopItem = F2(
	function (images, item) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card item-card')
				]),
			_List_fromArray(
				[
					A2($author$project$Main$viewItemArt, images, item.Q),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('item-card-body')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('item-card-title')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(item.co),
									A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('price-tag')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											'¥' + $elm$core$String$fromInt(item.a4))
										]))
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('item-card-desc')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(item.m)
								])),
							function () {
							var _v0 = item.aw;
							if (!_v0.$) {
								var limit = _v0.a;
								return A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('item-card-meta')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											'今日已用 ' + ($elm$core$String$fromInt(item.b1) + (' / ' + $elm$core$String$fromInt(limit))))
										]));
							} else {
								return $elm$html$Html$text('');
							}
						}(),
							function () {
							var _v1 = item.V;
							if (!_v1.$) {
								var reason = _v1.a;
								return A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('item-card-warn')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(reason)
										]));
							} else {
								return $elm$html$Html$text('');
							}
						}(),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('item-card-action')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('btn btn-outline btn-sm'),
											$elm$html$Html$Attributes$disabled(!item.bS),
											$elm$html$Html$Events$onClick(
											A2($author$project$Main$BuyItem, item.Q, 1))
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('購買')
										]))
								]))
						]))
				]));
	});
var $author$project$Main$viewLocationDetail = F2(
	function (images, detail) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('detail-view')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('detail-stands')
						]),
					A2(
						$elm$core$List$map,
						$author$project$Main$viewDetailStand(images),
						detail.a3)),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel detail-panel detail-panel-left')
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
													$elm$html$Html$text(detail.cj)
												]))
										]))
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('panel-scroll')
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
										$author$project$Main$viewAction(detail.dw),
										detail.bJ)),
									$elm$core$List$isEmpty(detail.aG) ? $elm$html$Html$text('') : A2(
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
													$elm$html$Html$Attributes$class('item-grid item-grid-shop')
												]),
											A2(
												$elm$core$List$map,
												$author$project$Main$viewShopItem(images),
												detail.aG))
										]))
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel detail-panel detail-panel-right')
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
											$elm$html$Html$text('在場角色與可觸發事件')
										]))
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('panel-scroll')
								]),
							_List_fromArray(
								[
									$elm$core$List$isEmpty(detail.a3) ? A2(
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
									A2($elm$core$List$map, $author$project$Main$viewPresentHeroine, detail.a3))
								]))
						]))
				]));
	});
var $author$project$Main$OpenLocation = function (a) {
	return {$: 3, a: a};
};
var $elm$html$Html$Attributes$title = $elm$html$Html$Attributes$stringProperty('title');
var $author$project$Main$viewHeroineBadge = F2(
	function (images, badge) {
		var avatarStyle = function () {
			if (badge.cV) {
				var _v0 = A2($author$project$Domain$ImageManifest$avatarUrl, images, badge.ak);
				if (!_v0.$) {
					var url = _v0.a;
					return _List_fromArray(
						[
							A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
						]);
				} else {
					return _List_Nil;
				}
			} else {
				return _List_Nil;
			}
		}();
		var avatarClass = $elm$html$Html$Attributes$classList(
			_List_fromArray(
				[
					_Utils_Tuple2('heroine-avatar', true),
					_Utils_Tuple2('heroine-avatar-locked', !badge.cV)
				]));
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('heroine-badge'),
					$elm$html$Html$Attributes$title(badge.co)
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					A2($elm$core$List$cons, avatarClass, avatarStyle),
					_List_fromArray(
						[
							badge.cV ? $elm$html$Html$text('') : A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('heroine-avatar-q')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('?')
								]))
						])),
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('heroine-badge-name')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(badge.co)
						]))
				]));
	});
var $author$project$Main$viewLocationCard = F2(
	function (images, loc) {
		var coverStyle = function () {
			var _v0 = A2($author$project$Domain$ImageManifest$sceneUrl, images, loc.dw);
			if (!_v0.$) {
				var url = _v0.a;
				return _List_fromArray(
					[
						A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
					]);
			} else {
				return _List_Nil;
			}
		}();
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
					A2(
						$elm$core$List$cons,
						$elm$html$Html$Attributes$class('location-cover'),
						coverStyle),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('location-cover-overlay')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$h3,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('location-cover-title')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(loc.co)
										])),
									(loc.cR > 0) ? A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('badge badge-event')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											'事件 ×' + $elm$core$String$fromInt(loc.cR))
										])) : $elm$html$Html$text('')
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('location-body')
						]),
					_List_fromArray(
						[
							$elm$core$List$isEmpty(loc.a3) ? A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('heroine-badges heroine-badges-empty')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('muted')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('目前沒有人在場')
										]))
								])) : A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('heroine-badges')
								]),
							A2(
								$elm$core$List$map,
								$author$project$Main$viewHeroineBadge(images),
								loc.a3)),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('card-meta')
								]),
							_List_fromArray(
								[
									loc.b9 ? A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('badge badge-shop')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('商店')
										])) : $elm$html$Html$text(''),
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('btn btn-primary btn-sm'),
											$elm$html$Html$Events$onClick(
											$author$project$Main$OpenLocation(loc.dw))
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('進入地點')
										]))
								]))
						]))
				]));
	});
var $author$project$Main$viewMap = F2(
	function (images, locations) {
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
							$elm$html$Html$Attributes$class('panel-scroll')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('location-grid')
								]),
							A2(
								$elm$core$List$map,
								$author$project$Main$viewLocationCard(images),
								locations))
						]))
				]));
	});
var $elm$html$Html$h4 = _VirtualDom_node('h4');
var $author$project$Main$viewProfile = F2(
	function (images, profile) {
		var portraitStyle = function () {
			var _v3 = A2($author$project$Domain$ImageManifest$avatarUrl, images, profile.ak);
			if (!_v3.$) {
				var url = _v3.a;
				return _List_fromArray(
					[
						A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
					]);
			} else {
				return _List_Nil;
			}
		}();
		var locationBgUrl = A2(
			$elm$core$Maybe$andThen,
			function (loc) {
				return A2($author$project$Domain$ImageManifest$sceneUrl, images, loc.dw);
			},
			profile.b_);
		var visualStyle = function () {
			if (!locationBgUrl.$) {
				var url = locationBgUrl.a;
				return _List_fromArray(
					[
						A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')')),
						A2($elm$html$Html$Attributes$style, 'background-size', 'cover'),
						A2($elm$html$Html$Attributes$style, 'background-position', 'center')
					]);
			} else {
				return _List_Nil;
			}
		}();
		var avatarStyle = function () {
			var _v1 = A2($author$project$Domain$ImageManifest$avatarUrl, images, profile.ak);
			if (!_v1.$) {
				var url = _v1.a;
				return _List_fromArray(
					[
						A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
					]);
			} else {
				return _List_Nil;
			}
		}();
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
					A2(
						$elm$core$List$cons,
						$elm$html$Html$Attributes$classList(
							_List_fromArray(
								[
									_Utils_Tuple2('profile-visual', true),
									_Utils_Tuple2(
									'has-bg',
									!_Utils_eq(locationBgUrl, $elm$core$Maybe$Nothing))
								])),
						visualStyle),
					_Utils_ap(
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								A2(
									$elm$core$List$cons,
									$elm$html$Html$Attributes$class('profile-portrait'),
									portraitStyle),
								_List_Nil)
							]),
						function () {
							var _v0 = profile.b_;
							if (!_v0.$) {
								var loc = _v0.a;
								return _List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('profile-location-tag')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(loc.co)
											]))
									]);
							} else {
								return _List_Nil;
							}
						}())),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('profile-body')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('profile-head')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$div,
									A2(
										$elm$core$List$cons,
										$elm$html$Html$Attributes$class('profile-avatar'),
										avatarStyle),
									_List_Nil),
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('profile-title')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$h3,
											_List_Nil,
											_List_fromArray(
												[
													$elm$html$Html$text(profile.co)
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
													'信任 ' + $elm$core$String$fromInt(profile.dR))
												]))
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
									$elm$html$Html$text(profile.bc)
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
											'badge ' + (profile.cd ? 'badge-ready' : 'badge-muted'))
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
											'badge ' + (profile.b6 ? 'badge-ready' : 'badge-muted'))
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('最終關係')
										])),
									profile.cY ? A2(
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
										$elm$core$List$length(profile.cW)) + '）'))
								])),
							$elm$core$List$isEmpty(profile.cW) ? A2(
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
														$elm$html$Html$text(intel.aR + '：')
													])),
												$elm$html$Html$text(intel.a9)
											]));
								},
								profile.cW))
						]))
				]));
	});
var $author$project$Main$viewProfiles = F2(
	function (images, profiles) {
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
									$elm$html$Html$text('已完成第一個事件而解鎖的角色，其情報與關係階段可隨時檢視')
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('panel-scroll')
						]),
					_List_fromArray(
						[
							$elm$core$List$isEmpty(profiles) ? A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('card empty-note')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('尚無已解鎖的角色；完成某角色的第一個事件後，才會解鎖並顯示於此。')
								])) : A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('profile-grid')
								]),
							A2(
								$elm$core$List$map,
								$author$project$Main$viewProfile(images),
								profiles))
						]))
				]));
	});
var $author$project$Main$StageDemo = {$: 17};
var $author$project$Main$StageInput = function (a) {
	return {$: 15, a: a};
};
var $author$project$Main$StagePlay = {$: 16};
var $elm$html$Html$input = _VirtualDom_node('input');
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
var $elm$html$Html$Attributes$type_ = $elm$html$Html$Attributes$stringProperty('type');
var $elm$html$Html$Attributes$value = $elm$html$Html$Attributes$stringProperty('value');
var $elm$html$Html$ol = _VirtualDom_node('ol');
var $author$project$Main$viewStageResult = function (maybeResult) {
	if (maybeResult.$ === 1) {
		return $elm$html$Html$text('');
	} else {
		var result = maybeResult.a;
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('test-result')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('test-result-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$h3,
							_List_Nil,
							_List_fromArray(
								[
									$elm$html$Html$text('播放結束・已返回選擇結果')
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('badge badge-trust')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('事件 ' + result.dL)
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('muted')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('劇本：' + result.dN)
						])),
					$elm$core$List$isEmpty(result.c9) ? A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('muted')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('這次播放沒有做出任何選擇。')
						])) : A2(
					$elm$html$Html$ol,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('test-result-list')
						]),
					A2(
						$elm$core$List$map,
						function (choice) {
							return A2(
								$elm$html$Html$li,
								_List_Nil,
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('test-result-beat')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('[' + (choice.bQ + ']'))
											])),
										$elm$html$Html$text(
										' 選項 #' + ($elm$core$String$fromInt(choice.cq) + ('：' + choice.aA)))
									]));
						},
						result.c9))
				]));
	}
};
var $author$project$Main$viewTestEventChip = function (ev) {
	return A2(
		$elm$html$Html$button,
		_List_fromArray(
			[
				$elm$html$Html$Attributes$class('test-event-chip'),
				$elm$html$Html$Events$onClick(
				$author$project$Main$StageInput(ev.c))
			]),
		_List_fromArray(
			[
				A2(
				$elm$html$Html$span,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('test-chip-id')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(ev.c)
					])),
				A2(
				$elm$html$Html$span,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('test-chip-title')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(ev.bG)
					]))
			]));
};
var $author$project$Main$viewStageTest = function (model) {
	var events = A2(
		$elm$core$List$map,
		function (ev) {
			return {
				c: $author$project$Domain$Types$eventIdOf(ev),
				bG: $author$project$Domain$Types$baseOf(ev).bG
			};
		},
		$elm$core$Dict$values(model.bE.aj));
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
								$elm$html$Html$text('劇本測試')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('subtitle')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('輸入事件 ID 播放演出；僅供測試舞台播放器，不會更動遊戲狀態')
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-scroll')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('test-play-row')
							]),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$input,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('test-input'),
										$elm$html$Html$Attributes$type_('text'),
										$elm$html$Html$Attributes$placeholder('輸入事件 ID，例如 ev_lin_chat1'),
										$elm$html$Html$Attributes$value(model.aJ),
										$elm$html$Html$Events$onInput($author$project$Main$StageInput)
									]),
								_List_Nil),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn btn-primary'),
										$elm$html$Html$Events$onClick($author$project$Main$StagePlay)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('▶ 播放')
									])),
								A2(
								$elm$html$Html$button,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('btn btn-outline'),
										$elm$html$Html$Events$onClick($author$project$Main$StageDemo)
									]),
								_List_fromArray(
									[
										$elm$html$Html$text('播放示範腳本')
									]))
							])),
						function () {
						var _v0 = model.G;
						if (!_v0.$) {
							var err = _v0.a;
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('test-error')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(err)
									]));
						} else {
							return $elm$html$Html$text('');
						}
					}(),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('test-section-title')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('可播放事件（點擊填入 ID）')
							])),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('test-event-chips')
							]),
						A2($elm$core$List$map, $author$project$Main$viewTestEventChip, events)),
						$author$project$Main$viewStageResult(model.y),
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('test-help')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('操作：空白鍵＝下一句（按住快進）｜↑↓＝移動選項｜Enter＝確認選項｜滑鼠點擊對話框可推進、點選項可直接選擇')
							]))
					]))
			]));
};
var $elm$core$List$sum = function (numbers) {
	return A3($elm$core$List$foldl, $elm$core$Basics$add, 0, numbers);
};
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
var $author$project$Main$viewStatsLocation = F2(
	function (countOf, location) {
		var rows = A2(
			$elm$core$List$map,
			function (a) {
				return {
					au: A2(countOf, location.c, a.c),
					aA: a.aA
				};
			},
			location.bL);
		var subtotal = $elm$core$List$sum(
			A2(
				$elm$core$List$map,
				function ($) {
					return $.au;
				},
				rows));
		var maxCount = A2(
			$elm$core$Maybe$withDefault,
			0,
			$elm$core$List$maximum(
				A2(
					$elm$core$List$map,
					function ($) {
						return $.au;
					},
					rows)));
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('card stats-location')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stats-location-head')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stats-location-name')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(location.co)
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stats-location-subtotal')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									'小計 ' + $elm$core$String$fromInt(subtotal))
								]))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stats-rows')
						]),
					A2(
						$elm$core$List$map,
						function (row) {
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stats-row')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stats-row-label')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(row.aA)
											])),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stats-bar-track')
											]),
										_List_fromArray(
											[
												A2(
												$elm$html$Html$div,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('stats-bar-fill'),
														A2(
														$elm$html$Html$Attributes$style,
														'width',
														(maxCount > 0) ? ($elm$core$String$fromInt(((row.au * 100) / maxCount) | 0) + '%') : '0%')
													]),
												_List_Nil)
											])),
										A2(
										$elm$html$Html$span,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stats-row-count')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(
												$elm$core$String$fromInt(row.au))
											]))
									]));
						},
						rows))
				]));
	});
var $author$project$Main$viewStats = function (state) {
	var locations = A2(
		$elm$core$List$sortBy,
		function ($) {
			return $.c;
		},
		$elm$core$Dict$values(state.dx));
	var countOf = F2(
		function (locationId, actionId) {
			return A2(
				$elm$core$Maybe$withDefault,
				0,
				A2(
					$elm$core$Dict$get,
					A2($author$project$Domain$Types$actionCountKey, locationId, actionId),
					state.c3));
		});
	var totalCount = $elm$core$List$sum(
		A2(
			$elm$core$List$concatMap,
			function (l) {
				return A2(
					$elm$core$List$map,
					function (a) {
						return A2(countOf, l.c, a.c);
					},
					l.bL);
			},
			locations));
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
								$elm$html$Html$text('行動統計')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('subtitle')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('記錄各地點常駐行動的累計執行次數（成功執行才計入，隨存檔保存）')
							])),
						A2(
						$elm$html$Html$span,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('stats-total')
							]),
						_List_fromArray(
							[
								$elm$html$Html$text(
								'總執行次數：' + $elm$core$String$fromInt(totalCount))
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('panel-scroll')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('stats-locations')
							]),
						A2(
							$elm$core$List$map,
							function (l) {
								return A2($author$project$Main$viewStatsLocation, countOf, l);
							},
							locations))
					]))
			]));
};
var $author$project$Main$viewBody = function (model) {
	var _v0 = model.e;
	switch (_v0.$) {
		case 0:
			var _v1 = model.l;
			switch (_v1) {
				case 0:
					return A2(
						$author$project$Main$viewMap,
						model.n,
						$author$project$Contract$ViewModel$getMapLocations(model.bE));
				case 1:
					return $author$project$Main$viewFocus(model.bE);
				case 2:
					return A2(
						$author$project$Main$viewProfiles,
						model.n,
						$author$project$Contract$ViewModel$getHeroineProfiles(model.bE));
				case 3:
					return A2(
						$author$project$Main$viewInventory,
						model.n,
						$author$project$Contract$ViewModel$getInventory(model.bE));
				case 4:
					return $author$project$Main$viewStats(model.bE);
				default:
					return $author$project$Main$viewStageTest(model);
			}
		case 1:
			var locationId = _v0.a;
			return A2(
				$author$project$Main$viewLocationDetail,
				model.n,
				A2($author$project$Contract$ViewModel$getLocationDetail, model.bE, locationId));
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
var $author$project$Main$GoToTitle = {$: 22};
var $author$project$Main$RestartGame = {$: 13};
var $author$project$Main$endingInfo = function (ending) {
	switch (ending.$) {
		case 0:
			var profile = ending.a;
			return {m: '三週的每一次取捨，都在最後匯成同一個名字。你們牽起了手。', bG: '戀人結局｜' + profile.co};
		case 1:
			var candidates = ending.a;
			return {
				m: '多人同時走進了彼此的心。請在「' + (A2(
					$elm$core$String$join,
					'、',
					A2(
						$elm$core$List$map,
						function ($) {
							return $.co;
						},
						candidates)) + '」之間，做出最後的選擇。'),
				bG: '最終抉擇'
			};
		case 2:
			var heroines = ending.a;
			return {
				m: '你對「' + (A2(
					$elm$core$String$join,
					'、',
					A2(
						$elm$core$List$map,
						function ($) {
							return $.co;
						},
						heroines)) + '」都許下了排他承諾，三週的時間管理終於迎來代價。'),
				bG: '修羅場・特殊結局'
			};
		case 3:
			var profile = ending.a;
			return {m: '與' + (profile.co + '的距離停在差一步的地方，帶著一點甘甜與遺憾。'), bG: '友人・遺憾未滿'};
		case 4:
			var mStat = ending.a;
			return {
				m: function () {
					if (!mStat.$) {
						var stat = mStat.a;
						return '這三週你把自己磨得更亮了：「' + (stat + '」成為最明顯的收穫。');
					} else {
						return '這三週你累積了足以改變生活的底氣。';
					}
				}(),
				bG: '個人成長結局'
			};
		default:
			return {m: '時間就這樣過去了，什麼都沒能抓牢，但也許下一次會不一樣。', bG: '平淡的三週'};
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
						$elm$html$Html$text(profile.co)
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
						'信任 ' + $elm$core$String$fromInt(profile.dR))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('muted')
					]),
				_List_fromArray(
					[
						$elm$html$Html$text(profile.bc)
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
										$elm$html$Html$text(info.bG)
									])),
								A2(
								$elm$html$Html$p,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('ending-desc')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(info.m)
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
												$elm$html$Html$Attributes$class('btn btn-outline'),
												$elm$html$Html$Events$onClick($author$project$Main$GoToTitle)
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('返回標題')
											])),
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
var $author$project$Main$ToggleFullscreen = {$: 19};
var $author$project$Main$ToggleMute = {$: 21};
var $author$project$Main$resourceChip = F3(
	function (label, value, extraClass) {
		return A2(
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
							$elm$html$Html$text(label)
						])),
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('chip-value ' + extraClass)
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(value)
						]))
				]));
	});
var $author$project$Main$viewHud = F3(
	function (isFullscreen, muted, hud) {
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
									'第 ' + ($elm$core$String$fromInt(hud.ax) + (' / ' + ($elm$core$String$fromInt(hud.aC) + ' 天'))))
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('pill pill-slot')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(hud.cK)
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
									hud.c_ + ('・傍晚降雨 ' + ($elm$core$String$fromInt(hud.bi) + '%')))
								])),
							hud.bl ? A2(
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
									$elm$html$Html$Attributes$class('stamina-block'),
									$elm$html$Html$Attributes$title('跨日睡眠固定 +65，不回滿')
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
											'體力 ' + ($elm$core$String$fromInt(hud.an) + (' / ' + $elm$core$String$fromInt(hud.aD))))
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
													$elm$core$String$fromInt(((hud.an * 100) / hud.aD) | 0) + '%')
												]),
											_List_Nil)
										]))
								])),
							A3(
							$author$project$Main$resourceChip,
							'金錢',
							'¥' + $elm$core$String$fromInt(hud.a1),
							'money'),
							A3(
							$author$project$Main$resourceChip,
							'知性',
							$elm$core$String$fromInt(hud.ao.bk),
							''),
							A3(
							$author$project$Main$resourceChip,
							'體格',
							$elm$core$String$fromInt(hud.ao.bt),
							''),
							A3(
							$author$project$Main$resourceChip,
							'魅力',
							$elm$core$String$fromInt(hud.ao.bf),
							'')
						])),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('icon-btn'),
							$elm$html$Html$Attributes$title(
							isFullscreen ? '退出全螢幕' : '切換全螢幕'),
							$elm$html$Html$Events$onClick($author$project$Main$ToggleFullscreen)
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn-glyph')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									isFullscreen ? '⤡' : '⛶')
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									isFullscreen ? '退出全螢幕' : '全螢幕')
								]))
						])),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('icon-btn'),
							$elm$html$Html$Attributes$classList(
							_List_fromArray(
								[
									_Utils_Tuple2('muted', muted)
								])),
							$elm$html$Html$Attributes$title(
							muted ? '開啟音效與音樂' : '靜音'),
							$elm$html$Html$Events$onClick($author$project$Main$ToggleMute)
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn-glyph')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									muted ? '🔇' : '🔊')
								])),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('icon-btn-label')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									muted ? '靜音' : '音效')
								]))
						]))
				]));
	});
var $author$project$Main$FocusTab = 1;
var $author$project$Main$InventoryTab = 3;
var $author$project$Main$ProfileTab = 2;
var $author$project$Main$StageTestTab = 5;
var $author$project$Main$StatsTab = 4;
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
var $author$project$Main$viewNav = F2(
	function (activeSlot, model) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('nav')
				]),
			_List_fromArray(
				[
					A3($author$project$Main$navButton, 0, '地圖', model.l),
					A3($author$project$Main$navButton, 1, '傾心清單', model.l),
					A3($author$project$Main$navButton, 2, '角色檔案', model.l),
					A3($author$project$Main$navButton, 3, '背包', model.l),
					A3($author$project$Main$navButton, 4, '統計', model.l),
					A3($author$project$Main$navButton, 5, '劇本測試', model.l),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('nav-spacer')
						]),
					_List_Nil),
					function () {
					if (!activeSlot.$) {
						var slot = activeSlot.a;
						return A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('nav-save-badge'),
									$elm$html$Html$Attributes$title('遊戲狀態有任何變動時會自動記憶至此槽位')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									'自動記憶・槽 ' + $elm$core$String$fromInt(slot))
								]));
					} else {
						return $elm$html$Html$text('');
					}
				}(),
					A2(
					$elm$html$Html$button,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('nav-btn nav-title-btn'),
							$elm$html$Html$Events$onClick($author$project$Main$GoToTitle)
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('⌂ 返回標題')
						]))
				]));
	});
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
var $author$project$Main$AcknowledgeSettlement = {$: 12};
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
										$elm$html$Html$text(s.ai)
									])),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-grid')
									]),
								_List_fromArray(
									[
										A2($author$project$Main$settlementStat, '信任度', s.cU),
										A2($author$project$Main$settlementStat, '體力', s.T)
									])),
								$elm$core$List$isEmpty(s.bg) ? $elm$html$Html$text('') : A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-line')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'消耗道具：' + A2($elm$core$String$join, '、', s.bg))
									])),
								$elm$core$List$isEmpty(s.bH) ? $elm$html$Html$text('') : A2(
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
											s.bH))
									])),
								$elm$core$List$isEmpty(s.bx) ? $elm$html$Html$text('') : A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('settlement-warn')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(
										'已撤銷事件：' + A2($elm$core$String$join, '、', s.bx))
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
var $elm$virtual_dom$VirtualDom$map = _VirtualDom_map;
var $elm$html$Html$map = $elm$virtual_dom$VirtualDom$map;
var $author$project$Stage$Player$Abort = {$: 9};
var $author$project$Stage$Player$ToggleAvatar = {$: 7};
var $author$project$Stage$Player$ToggleStand = {$: 6};
var $author$project$Stage$Player$ToggleViewMode = {$: 8};
var $author$project$Stage$Script$castMember = F2(
	function (id, script) {
		return $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (member) {
					return _Utils_eq(member.c, id);
				},
				script.bV));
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
var $author$project$Stage$Player$activeActor = F2(
	function (script, playback) {
		var latestSpeaker = $elm$core$List$head(
			$elm$core$List$reverse(
				A2(
					$elm$core$List$filterMap,
					function (beat) {
						if (!beat.$) {
							var line = beat.a;
							var _v2 = line.v;
							if (_v2.$ === 3) {
								var id = _v2.a;
								return $elm$core$Maybe$Just(id);
							} else {
								return $elm$core$Maybe$Nothing;
							}
						} else {
							return $elm$core$Maybe$Nothing;
						}
					},
					A2($elm$core$List$take, playback.I + 1, script.bR))));
		var _v0 = A2(
			$elm$core$Maybe$andThen,
			function (id) {
				return A2($author$project$Stage$Script$castMember, id, script);
			},
			latestSpeaker);
		if (!_v0.$) {
			var member = _v0.a;
			return $elm$core$Maybe$Just(member);
		} else {
			return $elm$core$List$head(script.bV);
		}
	});
var $author$project$Stage$Player$backdropStyle = function (script) {
	var _v0 = script.bO;
	if (!_v0.$) {
		var url = _v0.a;
		return _List_fromArray(
			[
				A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
			]);
	} else {
		return _List_Nil;
	}
};
var $author$project$Stage$Script$motionName = function (motion) {
	switch (motion) {
		case 0:
			return 'jump';
		case 1:
			return 'shake';
		case 2:
			return 'bob';
		case 3:
			return 'nod';
		case 4:
			return 'sink';
		case 5:
			return 'recoil';
		case 6:
			return 'leanin';
		case 7:
			return 'sway';
		default:
			return 'pop';
	}
};
var $author$project$Stage$Player$motionForBeat = F2(
	function (member, maybeBeat) {
		if ((!maybeBeat.$) && (!maybeBeat.a.$)) {
			var line = maybeBeat.a.a;
			var _v1 = $elm$core$List$head(
				A2(
					$elm$core$List$filter,
					function (cue) {
						return _Utils_eq(cue.H, member.c);
					},
					line.C));
			if (!_v1.$) {
				var cue = _v1.a;
				return _Utils_Tuple2(
					' motion-' + $author$project$Stage$Script$motionName(cue.L),
					line.c + ('|' + $author$project$Stage$Script$motionName(cue.L)));
			} else {
				return _Utils_Tuple2('', line.c + '|idle');
			}
		} else {
			return _Utils_Tuple2('', 'idle');
		}
	});
var $elm$virtual_dom$VirtualDom$keyedNode = function (tag) {
	return _VirtualDom_keyedNode(
		_VirtualDom_noScript(tag));
};
var $elm$html$Html$Keyed$node = $elm$virtual_dom$VirtualDom$keyedNode;
var $author$project$Stage$Player$viewActor = F2(
	function (member, maybeBeat) {
		var _v0 = A2($author$project$Stage$Player$motionForBeat, member, maybeBeat);
		var motionClass = _v0.a;
		var key = _v0.b;
		return A3(
			$elm$html$Html$Keyed$node,
			'div',
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('stage-actor')
				]),
			_List_fromArray(
				[
					_Utils_Tuple2(
					key,
					A2(
						$elm$html$Html$div,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('stage-actor-inner')
							]),
						_List_fromArray(
							[
								function () {
								var _v1 = member.cN;
								if (!_v1.$) {
									var url = _v1.a;
									return A2(
										$elm$html$Html$img,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stage-stand' + motionClass),
												$elm$html$Html$Attributes$src(url),
												$elm$html$Html$Attributes$alt(member.co)
											]),
										_List_Nil);
								} else {
									return A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('stage-stand-fallback')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text(member.co)
											]));
								}
							}()
							])))
				]));
	});
var $author$project$Stage$Player$viewAvatar = F2(
	function (member, maybeBeat) {
		var _v0 = A2($author$project$Stage$Player$motionForBeat, member, maybeBeat);
		var motionClass = _v0.a;
		var key = _v0.b;
		return A3(
			$elm$html$Html$Keyed$node,
			'div',
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('stage-avatar')
				]),
			_List_fromArray(
				[
					_Utils_Tuple2(
					key,
					function () {
						var _v1 = member.bN;
						if (!_v1.$) {
							var url = _v1.a;
							return A2(
								$elm$html$Html$img,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stage-avatar-img' + motionClass),
										$elm$html$Html$Attributes$src(url),
										$elm$html$Html$Attributes$alt(member.co)
									]),
								_List_Nil);
						} else {
							return A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('stage-avatar-fallback')
									]),
								_List_fromArray(
									[
										$elm$html$Html$text(member.co)
									]));
						}
					}())
				]));
	});
var $author$project$Stage$Player$ClickOption = function (a) {
	return {$: 5, a: a};
};
var $author$project$Stage$Player$viewOption = F2(
	function (selected, option) {
		return A2(
			$elm$html$Html$button,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('stage-choice-btn'),
					$elm$html$Html$Attributes$classList(
					_List_fromArray(
						[
							_Utils_Tuple2(
							'selected',
							_Utils_eq(option.aX, selected)),
							_Utils_Tuple2('locked', !option.aU)
						])),
					$elm$html$Html$Attributes$disabled(!option.aU),
					$elm$html$Html$Events$onClick(
					$author$project$Stage$Player$ClickOption(option.aX))
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stage-choice-label')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(option.aA)
						])),
					function () {
					var _v0 = option.a0;
					if (!_v0.$) {
						var reason = _v0.a;
						return A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stage-choice-lock')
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
	});
var $author$project$Stage$Player$viewChoiceBeat = F2(
	function (choiceBeat, playback) {
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('stage-choice-panel')
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stage-choice-prompt')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(
							A2($elm$core$Maybe$withDefault, '請選擇你的回應', choiceBeat.cy))
						])),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stage-choice-list')
						]),
					A2(
						$elm$core$List$map,
						$author$project$Stage$Player$viewOption(playback.aa),
						choiceBeat.cr))
				]));
	});
var $author$project$Stage$Player$ClickAdvance = {$: 4};
var $author$project$Stage$Script$speakerLabel = F2(
	function (script, speaker) {
		switch (speaker.$) {
			case 0:
				return '旁白';
			case 1:
				return '你';
			case 2:
				return '我・心聲';
			default:
				var id = speaker.a;
				return A2(
					$elm$core$Maybe$withDefault,
					id,
					A2(
						$elm$core$Maybe$map,
						function ($) {
							return $.co;
						},
						A2($author$project$Stage$Script$castMember, id, script)));
		}
	});
var $author$project$Stage$Player$isVisibleBeat = function (beat) {
	if (beat.$ === 2) {
		return false;
	} else {
		return true;
	}
};
var $author$project$Stage$Player$visibleBeats = function (script) {
	return A2($elm$core$List$filter, $author$project$Stage$Player$isVisibleBeat, script.bR);
};
var $author$project$Stage$Player$visiblePosition = F2(
	function (script, playback) {
		return $elm$core$List$length(
			A2(
				$elm$core$List$filter,
				$author$project$Stage$Player$isVisibleBeat,
				A2($elm$core$List$take, playback.I + 1, script.bR)));
	});
var $author$project$Stage$Player$viewDialogue = F3(
	function (script, line, playback) {
		var totalChars = $elm$core$String$length(line.z);
		var typing = _Utils_cmp(playback.aF, totalChars) < 0;
		var shown = A2($elm$core$String$left, playback.aF, line.z);
		var isNarrator = _Utils_eq(line.v, $author$project$Stage$Script$Narrator);
		var isInnerThought = _Utils_eq(line.v, $author$project$Stage$Script$InnerThought);
		var speakerClass = isInnerThought ? 'stage-speaker inner-thought' : (isNarrator ? 'stage-speaker narrator' : 'stage-speaker');
		var dialogueClass = isInnerThought ? 'stage-dialogue inner-thought' : 'stage-dialogue';
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class(dialogueClass),
					$elm$html$Html$Events$onClick($author$project$Stage$Player$ClickAdvance)
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stage-namebar')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class(speakerClass)
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									A2($author$project$Stage$Script$speakerLabel, script, line.v))
								])),
							function () {
							var _v0 = line.u;
							if (!_v0.$) {
								var expression = _v0.a;
								return A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-expr')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(expression)
										]));
							} else {
								return $elm$html$Html$text('');
							}
						}(),
							function () {
							var _v1 = line.x;
							if (!_v1.$) {
								var sfx = _v1.a;
								return A2(
									$elm$html$Html$span,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-sfx')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('♪ ' + sfx)
										]));
							} else {
								return $elm$html$Html$text('');
							}
						}(),
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stage-counter')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text(
									$elm$core$String$fromInt(
										A2($author$project$Stage$Player$visiblePosition, script, playback)) + (' / ' + $elm$core$String$fromInt(
										$elm$core$List$length(
											$author$project$Stage$Player$visibleBeats(script)))))
								]))
						])),
					A2(
					$elm$html$Html$p,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class(
							'stage-text' + (isInnerThought ? ' inner-thought' : ''))
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(shown),
							typing ? A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stage-caret')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('▍')
								])) : $elm$html$Html$text('')
						]))
				]));
	});
var $author$project$Stage$Player$view = F3(
	function (config, script, playback) {
		var modeClass = function () {
			var _v5 = playback.ae;
			if (!_v5) {
				return 'stage-mode-theater';
			} else {
				return 'stage-mode-full';
			}
		}();
		var beat = A2($author$project$Stage$Player$currentBeat, script, playback);
		var actor = A2($author$project$Stage$Player$activeActor, script, playback);
		return A2(
			$elm$html$Html$div,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('stage-overlay ' + modeClass)
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$div,
					A2(
						$elm$core$List$cons,
						$elm$html$Html$Attributes$class('stage-scene'),
						$author$project$Stage$Player$backdropStyle(script)),
					_List_Nil),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stage-topbar')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$span,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stage-title')
								]),
							_List_fromArray(
								[
									$elm$html$Html$text('▶ ' + script.bG)
								])),
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stage-topbar-actions')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-toggle stage-mode-toggle'),
											$elm$html$Html$Attributes$classList(
											_List_fromArray(
												[
													_Utils_Tuple2('on', !playback.ae)
												])),
											$elm$html$Html$Events$onClick($author$project$Stage$Player$ToggleViewMode),
											$elm$html$Html$Attributes$title('切換顯示模式（劇院／全畫面）')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											(!playback.ae) ? '模式：劇院' : '模式：全畫面')
										])),
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-toggle'),
											$elm$html$Html$Attributes$classList(
											_List_fromArray(
												[
													_Utils_Tuple2('on', playback.ac)
												])),
											$elm$html$Html$Events$onClick($author$project$Stage$Player$ToggleStand),
											$elm$html$Html$Attributes$title('切換前景立繪顯示')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											playback.ac ? '立繪：開' : '立繪：關')
										])),
									A2(
									$elm$html$Html$button,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-toggle'),
											$elm$html$Html$Attributes$classList(
											_List_fromArray(
												[
													_Utils_Tuple2('on', playback.ab)
												])),
											$elm$html$Html$Events$onClick($author$project$Stage$Player$ToggleAvatar),
											$elm$html$Html$Attributes$title('切換對話框左側大頭像顯示')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											playback.ab ? '大頭像：開' : '大頭像：關')
										])),
									function () {
									var _v0 = config.db;
									if (!_v0.$) {
										var label = _v0.a;
										return A2(
											$elm$html$Html$button,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('stage-close'),
													$elm$html$Html$Events$onClick($author$project$Stage$Player$Abort)
												]),
											_List_fromArray(
												[
													$elm$html$Html$text(label)
												]));
									} else {
										return $elm$html$Html$text('');
									}
								}()
								]))
						])),
					function () {
					if (playback.ac) {
						if (!actor.$) {
							var member = actor.a;
							return A2($author$project$Stage$Player$viewActor, member, beat);
						} else {
							return $elm$html$Html$text('');
						}
					} else {
						return $elm$html$Html$text('');
					}
				}(),
					function () {
					if (playback.ab) {
						if (!actor.$) {
							var member = actor.a;
							return A2($author$project$Stage$Player$viewAvatar, member, beat);
						} else {
							return $elm$html$Html$text('');
						}
					} else {
						return $elm$html$Html$text('');
					}
				}(),
					function () {
					var _v3 = playback.aE;
					if (_v3.$ === 1) {
						return A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('stage-dialogue')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-namebar')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$span,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('stage-speaker narrator')
												]),
											_List_fromArray(
												[
													$elm$html$Html$text('— 劇終 —')
												]))
										])),
									A2(
									$elm$html$Html$p,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('stage-text')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text('播放結束。')
										]))
								]));
					} else {
						_v4$2:
						while (true) {
							if (!beat.$) {
								switch (beat.a.$) {
									case 0:
										var line = beat.a.a;
										return A3($author$project$Stage$Player$viewDialogue, script, line, playback);
									case 1:
										var choiceBeat = beat.a.a;
										return A2($author$project$Stage$Player$viewChoiceBeat, choiceBeat, playback);
									default:
										break _v4$2;
								}
							} else {
								break _v4$2;
							}
						}
						return $elm$html$Html$text('');
					}
				}(),
					A2(
					$elm$html$Html$div,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('stage-footer')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text('空白鍵：下一句（按住快進）　↑↓：選擇　Enter：確認　滑鼠點擊：推進／選擇')
						]))
				]));
	});
var $author$project$Main$viewStage = function (model) {
	var _v0 = model.g;
	if (_v0.$ === 1) {
		return $elm$html$Html$text('');
	} else {
		var session = _v0.a;
		var closeLabel = function () {
			var _v1 = session.Y;
			if (!_v1.$) {
				return $elm$core$Maybe$Just('結束播放');
			} else {
				return $elm$core$Maybe$Nothing;
			}
		}();
		return A2(
			$elm$html$Html$map,
			$author$project$Main$StageMsg,
			A3(
				$author$project$Stage$Player$view,
				{db: closeLabel},
				session._,
				session.M));
	}
};
var $author$project$Main$ClearToast = {$: 14};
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
var $author$project$Main$viewGame = function (model) {
	var hud = $author$project$Contract$ViewModel$getHudState(model.bE);
	var frameBgStyle = function () {
		var _v0 = $author$project$Main$frameBackgroundUrl(model);
		if (!_v0.$) {
			var url = _v0.a;
			return _List_fromArray(
				[
					A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
				]);
		} else {
			return _List_Nil;
		}
	}();
	return {
		bd: _List_fromArray(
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
						$elm$html$Html$Attributes$class('frame-wrap')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						A2(
							$elm$core$List$cons,
							$elm$html$Html$Attributes$class('frame'),
							$author$project$Main$textureStyle(model.n)),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								A2(
									$elm$core$List$cons,
									$elm$html$Html$Attributes$class('frame-bg'),
									frameBgStyle),
								_List_Nil),
								A3($author$project$Main$viewHud, model.aY, model.al, hud),
								A2($author$project$Main$viewNav, model.ag, model),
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
								$author$project$Main$viewRevokePrompt(model.k),
								A2(
								$author$project$Main$viewSettlement,
								$author$project$Contract$ViewModel$getLastEventSettlement(model.bE),
								model.e),
								A2(
								$author$project$Main$viewEnding,
								$author$project$Contract$ViewModel$getEndingResult(model.bE),
								model.e),
								$author$project$Main$viewStage(model)
							]))
					]))
			]),
		bG: '三週物語｜戀愛文字時間管理'
	};
};
var $author$project$Main$TitleCancel = {$: 26};
var $author$project$Main$TitleChooseLoadSlot = function (a) {
	return {$: 28, a: a};
};
var $author$project$Main$TitleChooseNewSlot = function (a) {
	return {$: 27, a: a};
};
var $author$project$Main$TitleContinue = {$: 24};
var $author$project$Main$TitleLoad = {$: 25};
var $author$project$Main$TitleNewGame = {$: 23};
var $elm$html$Html$h1 = _VirtualDom_node('h1');
var $author$project$Domain$Save$summaryOf = function (entry) {
	var s = entry.bE;
	var trustText = A2(
		$elm$core$String$join,
		'・',
		A2(
			$elm$core$List$map,
			function (h) {
				return A2($author$project$Domain$Engine$displayName, s, h) + (' ' + $elm$core$String$fromInt(h.dR));
			},
			$elm$core$Dict$values(s.cb)));
	return '第 ' + ($elm$core$String$fromInt(s.at.ax) + (' / ' + ($elm$core$String$fromInt(s.at.aC) + (' 天・' + ($author$project$Domain$Engine$slotLabel(s.at.aH) + ('　¥' + ($elm$core$String$fromInt(s.dF.a1) + ('　' + trustText))))))));
};
var $author$project$Main$titleMenuButton = F4(
	function (glyph, label, enabled, msg) {
		return A2(
			$elm$html$Html$button,
			_List_fromArray(
				[
					$elm$html$Html$Attributes$class('title-btn'),
					$elm$html$Html$Attributes$disabled(!enabled),
					$elm$html$Html$Events$onClick(msg)
				]),
			_List_fromArray(
				[
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('title-btn-glyph')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(glyph)
						])),
					A2(
					$elm$html$Html$span,
					_List_fromArray(
						[
							$elm$html$Html$Attributes$class('title-btn-label')
						]),
					_List_fromArray(
						[
							$elm$html$Html$text(label)
						]))
				]));
	});
var $author$project$Main$formatSavedAt = function (s) {
	return ($elm$core$String$length(s) >= 16) ? (A2($elm$core$String$left, 10, s) + (' ' + A2(
		$elm$core$String$dropLeft,
		11,
		A2($elm$core$String$left, 16, s)))) : s;
};
var $author$project$Domain$Save$slotCount = 3;
var $author$project$Main$titleSlotPicker = F5(
	function (heading, isNew, store, onPick, onBack) {
		return _List_fromArray(
			[
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('title-panel-head')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$h2,
						_List_Nil,
						_List_fromArray(
							[
								$elm$html$Html$text(heading)
							])),
						A2(
						$elm$html$Html$button,
						_List_fromArray(
							[
								$elm$html$Html$Attributes$class('btn btn-ghost btn-sm'),
								$elm$html$Html$Events$onClick(onBack)
							]),
						_List_fromArray(
							[
								$elm$html$Html$text('← 返回')
							]))
					])),
				A2(
				$elm$html$Html$div,
				_List_fromArray(
					[
						$elm$html$Html$Attributes$class('title-slot-list')
					]),
				A2(
					$elm$core$List$map,
					function (slot) {
						var entry = A2($author$project$Domain$Save$entryAt, slot, store);
						return A2(
							$elm$html$Html$button,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('title-slot'),
									$elm$html$Html$Attributes$classList(
									_List_fromArray(
										[
											_Utils_Tuple2(
											'filled',
											!_Utils_eq(entry, $elm$core$Maybe$Nothing))
										])),
									$elm$html$Html$Attributes$disabled(
									(!isNew) && _Utils_eq(entry, $elm$core$Maybe$Nothing)),
									$elm$html$Html$Events$onClick(
									onPick(slot))
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('title-slot-num')
										]),
									_List_fromArray(
										[
											$elm$html$Html$text(
											'記憶槽 ' + $elm$core$String$fromInt(slot))
										])),
									function () {
									if (!entry.$) {
										var e = entry.a;
										return A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('title-slot-info')
												]),
											_List_fromArray(
												[
													A2(
													$elm$html$Html$div,
													_List_fromArray(
														[
															$elm$html$Html$Attributes$class('title-slot-summary')
														]),
													_List_fromArray(
														[
															$elm$html$Html$text(
															$author$project$Domain$Save$summaryOf(e))
														])),
													A2(
													$elm$html$Html$div,
													_List_fromArray(
														[
															$elm$html$Html$Attributes$class('title-slot-time')
														]),
													_List_fromArray(
														[
															$elm$html$Html$text(
															$author$project$Main$formatSavedAt(e.cI))
														]))
												]));
									} else {
										return A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('title-slot-info empty')
												]),
											_List_fromArray(
												[
													$elm$html$Html$text(
													isNew ? '空槽位・開始新遊戲（將覆蓋原有紀錄）' : '空槽位')
												]));
									}
								}()
								]));
					},
					A2($elm$core$List$range, 1, $author$project$Domain$Save$slotCount)))
			]);
	});
var $author$project$Main$viewTitle = function (model) {
	var frameBgStyle = function () {
		var _v3 = A2($author$project$Domain$ImageManifest$sceneUrl, model.n, 'loc_park');
		if (!_v3.$) {
			var url = _v3.a;
			return _List_fromArray(
				[
					A2($elm$html$Html$Attributes$style, 'background-image', 'url(\'' + (url + '\')'))
				]);
		} else {
			return _List_Nil;
		}
	}();
	return {
		bd: _List_fromArray(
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
						$elm$html$Html$Attributes$class('frame-wrap')
					]),
				_List_fromArray(
					[
						A2(
						$elm$html$Html$div,
						A2(
							$elm$core$List$cons,
							$elm$html$Html$Attributes$class('frame title-frame'),
							$author$project$Main$textureStyle(model.n)),
						_List_fromArray(
							[
								A2(
								$elm$html$Html$div,
								A2(
									$elm$core$List$cons,
									$elm$html$Html$Attributes$class('frame-bg title-bg'),
									frameBgStyle),
								_List_Nil),
								A2(
								$elm$html$Html$div,
								_List_fromArray(
									[
										$elm$html$Html$Attributes$class('title-overlay')
									]),
								_List_fromArray(
									[
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('title-hero')
											]),
										_List_fromArray(
											[
												A2(
												$elm$html$Html$div,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('title-kicker')
													]),
												_List_fromArray(
													[
														$elm$html$Html$text('戀愛文字時間管理')
													])),
												A2(
												$elm$html$Html$h1,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('title-main')
													]),
												_List_fromArray(
													[
														$elm$html$Html$text('三週物語')
													])),
												A2(
												$elm$html$Html$div,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('title-rule')
													]),
												_List_Nil),
												A2(
												$elm$html$Html$p,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('title-tagline')
													]),
												_List_fromArray(
													[
														$elm$html$Html$text('二十一天，四個時段，三份心動。')
													]))
											])),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('title-panel')
											]),
										function () {
											var _v0 = model.N;
											switch (_v0) {
												case 0:
													return _List_fromArray(
														[
															A2(
															$elm$html$Html$div,
															_List_fromArray(
																[
																	$elm$html$Html$Attributes$class('title-panel-head')
																]),
															_List_fromArray(
																[
																	A2(
																	$elm$html$Html$h2,
																	_List_Nil,
																	_List_fromArray(
																		[
																			$elm$html$Html$text('請選擇')
																		]))
																])),
															A2(
															$elm$html$Html$div,
															_List_fromArray(
																[
																	$elm$html$Html$Attributes$class('title-menu')
																]),
															_List_fromArray(
																[
																	A4($author$project$Main$titleMenuButton, '✿', '新遊戲', true, $author$project$Main$TitleNewGame),
																	A4(
																	$author$project$Main$titleMenuButton,
																	'▶',
																	'繼續遊戲',
																	!_Utils_eq(
																		$author$project$Domain$Save$lastEntry(model.F),
																		$elm$core$Maybe$Nothing),
																	$author$project$Main$TitleContinue),
																	A4(
																	$author$project$Main$titleMenuButton,
																	'▤',
																	'讀取遊戲',
																	!$elm$core$List$isEmpty(model.F.aV),
																	$author$project$Main$TitleLoad)
																])),
															function () {
															var _v1 = $author$project$Domain$Save$lastEntry(model.F);
															if (!_v1.$) {
																var entry = _v1.a;
																return A2(
																	$elm$html$Html$div,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$class('title-hint')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text(
																			'繼續遊戲將讀取最後遊玩的記憶槽 ' + ($elm$core$String$fromInt(entry.aH) + ('：' + $author$project$Domain$Save$summaryOf(entry))))
																		]));
															} else {
																return A2(
																	$elm$html$Html$div,
																	_List_fromArray(
																		[
																			$elm$html$Html$Attributes$class('title-hint')
																		]),
																	_List_fromArray(
																		[
																			$elm$html$Html$text('尚未有遊玩紀錄，從「新遊戲」開始吧。')
																		]));
															}
														}()
														]);
												case 1:
													return A5($author$project$Main$titleSlotPicker, '新遊戲・選擇記憶槽位', true, model.F, $author$project$Main$TitleChooseNewSlot, $author$project$Main$TitleCancel);
												default:
													return A5($author$project$Main$titleSlotPicker, '讀取遊戲・選擇記憶槽位', false, model.F, $author$project$Main$TitleChooseLoadSlot, $author$project$Main$TitleCancel);
											}
										}()),
										function () {
										var _v2 = model.A;
										if (!_v2.$) {
											var msg = _v2.a;
											return A2(
												$elm$html$Html$div,
												_List_fromArray(
													[
														$elm$html$Html$Attributes$class('title-message')
													]),
												_List_fromArray(
													[
														$elm$html$Html$text(msg)
													]));
										} else {
											return $elm$html$Html$text('');
										}
									}(),
										A2(
										$elm$html$Html$div,
										_List_fromArray(
											[
												$elm$html$Html$Attributes$class('title-footer')
											]),
										_List_fromArray(
											[
												$elm$html$Html$text('遊戲進度有任何變動時，會自動記憶至目前使用的記憶槽位')
											]))
									]))
							]))
					]))
			]),
		bG: '三週物語｜標題'
	};
};
var $author$project$Main$view = function (model) {
	var _v0 = model.a$;
	if (!_v0.$) {
		var err = _v0.a;
		return {
			bd: _List_fromArray(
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
							$elm$html$Html$Attributes$class('frame-wrap')
						]),
					_List_fromArray(
						[
							A2(
							$elm$html$Html$div,
							_List_fromArray(
								[
									$elm$html$Html$Attributes$class('frame')
								]),
							_List_fromArray(
								[
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('frame-bg')
										]),
									_List_Nil),
									A2(
									$elm$html$Html$div,
									_List_fromArray(
										[
											$elm$html$Html$Attributes$class('content')
										]),
									_List_fromArray(
										[
											A2(
											$elm$html$Html$div,
											_List_fromArray(
												[
													$elm$html$Html$Attributes$class('panel')
												]),
											_List_fromArray(
												[
													A2(
													$elm$html$Html$h2,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text('資料載入失敗')
														])),
													A2(
													$elm$html$Html$p,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text('無法讀取 assets/game-data.json 或解碼內容：')
														])),
													A2(
													$elm$html$Html$pre,
													_List_Nil,
													_List_fromArray(
														[
															$elm$html$Html$text(err)
														]))
												]))
										]))
								]))
						]))
				]),
			bG: '三週物語｜資料載入失敗'
		};
	} else {
		var _v1 = model.S;
		if (!_v1) {
			return $author$project$Main$viewTitle(model);
		} else {
			return $author$project$Main$viewGame(model);
		}
	}
};
var $author$project$Main$main = $elm$browser$Browser$application(
	{du: $author$project$Main$init, dC: $author$project$Main$UrlChanged, dD: $author$project$Main$LinkClicked, dO: $author$project$Main$subscriptions, dS: $author$project$Main$update, dT: $author$project$Main$view});
_Platform_export({'Main':{'init':$author$project$Main$main($elm$json$Json$Decode$value)(0)}});}(this));