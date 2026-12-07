// Attack Shark X11 protocol: bundled from github.com/HarukaYamamoto0/attack-shark-x11-driver (MIT, (c) 2026 HarukaYamamoto0)

// node:buffer
var lookup = [];
var revLookup = [];
var code = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
for (i = 0, len = code.length;i < len; ++i)
  lookup[i] = code[i], revLookup[code.charCodeAt(i)] = i;
var i;
var len;
revLookup[45] = 62;
revLookup[95] = 63;
function getLens(b64) {
  var len = b64.length;
  if (len % 4 > 0)
    throw Error("Invalid string. Length must be a multiple of 4");
  var validLen = b64.indexOf("=");
  if (validLen === -1)
    validLen = len;
  var placeHoldersLen = validLen === len ? 0 : 4 - validLen % 4;
  return [validLen, placeHoldersLen];
}
function _byteLength(validLen, placeHoldersLen) {
  return (validLen + placeHoldersLen) * 3 / 4 - placeHoldersLen;
}
function toByteArray(b64) {
  var tmp, lens = getLens(b64), validLen = lens[0], placeHoldersLen = lens[1], arr = new Uint8Array(_byteLength(validLen, placeHoldersLen)), curByte = 0, len = placeHoldersLen > 0 ? validLen - 4 : validLen, i;
  for (i = 0;i < len; i += 4)
    tmp = revLookup[b64.charCodeAt(i)] << 18 | revLookup[b64.charCodeAt(i + 1)] << 12 | revLookup[b64.charCodeAt(i + 2)] << 6 | revLookup[b64.charCodeAt(i + 3)], arr[curByte++] = tmp >> 16 & 255, arr[curByte++] = tmp >> 8 & 255, arr[curByte++] = tmp & 255;
  if (placeHoldersLen === 2)
    tmp = revLookup[b64.charCodeAt(i)] << 2 | revLookup[b64.charCodeAt(i + 1)] >> 4, arr[curByte++] = tmp & 255;
  if (placeHoldersLen === 1)
    tmp = revLookup[b64.charCodeAt(i)] << 10 | revLookup[b64.charCodeAt(i + 1)] << 4 | revLookup[b64.charCodeAt(i + 2)] >> 2, arr[curByte++] = tmp >> 8 & 255, arr[curByte++] = tmp & 255;
  return arr;
}
function tripletToBase64(num) {
  return lookup[num >> 18 & 63] + lookup[num >> 12 & 63] + lookup[num >> 6 & 63] + lookup[num & 63];
}
function encodeChunk(uint8, start, end) {
  var tmp, output = [];
  for (var i = start;i < end; i += 3)
    tmp = (uint8[i] << 16 & 16711680) + (uint8[i + 1] << 8 & 65280) + (uint8[i + 2] & 255), output.push(tripletToBase64(tmp));
  return output.join("");
}
function fromByteArray(uint8) {
  var tmp, len = uint8.length, extraBytes = len % 3, parts = [], maxChunkLength = 16383;
  for (var i = 0, len2 = len - extraBytes;i < len2; i += maxChunkLength)
    parts.push(encodeChunk(uint8, i, i + maxChunkLength > len2 ? len2 : i + maxChunkLength));
  if (extraBytes === 1)
    tmp = uint8[len - 1], parts.push(lookup[tmp >> 2] + lookup[tmp << 4 & 63] + "==");
  else if (extraBytes === 2)
    tmp = (uint8[len - 2] << 8) + uint8[len - 1], parts.push(lookup[tmp >> 10] + lookup[tmp >> 4 & 63] + lookup[tmp << 2 & 63] + "=");
  return parts.join("");
}
function read(buffer, offset, isLE, mLen, nBytes) {
  var e, m, eLen = nBytes * 8 - mLen - 1, eMax = (1 << eLen) - 1, eBias = eMax >> 1, nBits = -7, i = isLE ? nBytes - 1 : 0, d = isLE ? -1 : 1, s = buffer[offset + i];
  i += d, e = s & (1 << -nBits) - 1, s >>= -nBits, nBits += eLen;
  for (;nBits > 0; e = e * 256 + buffer[offset + i], i += d, nBits -= 8)
    ;
  m = e & (1 << -nBits) - 1, e >>= -nBits, nBits += mLen;
  for (;nBits > 0; m = m * 256 + buffer[offset + i], i += d, nBits -= 8)
    ;
  if (e === 0)
    e = 1 - eBias;
  else if (e === eMax)
    return m ? NaN : (s ? -1 : 1) * (1 / 0);
  else
    m = m + Math.pow(2, mLen), e = e - eBias;
  return (s ? -1 : 1) * m * Math.pow(2, e - mLen);
}
function write(buffer, value, offset, isLE, mLen, nBytes) {
  var e, m, c, eLen = nBytes * 8 - mLen - 1, eMax = (1 << eLen) - 1, eBias = eMax >> 1, rt = mLen === 23 ? Math.pow(2, -24) - Math.pow(2, -77) : 0, i = isLE ? 0 : nBytes - 1, d = isLE ? 1 : -1, s = value < 0 || value === 0 && 1 / value < 0 ? 1 : 0;
  if (value = Math.abs(value), isNaN(value) || value === 1 / 0)
    m = isNaN(value) ? 1 : 0, e = eMax;
  else {
    if (e = Math.floor(Math.log(value) / Math.LN2), value * (c = Math.pow(2, -e)) < 1)
      e--, c *= 2;
    if (e + eBias >= 1)
      value += rt / c;
    else
      value += rt * Math.pow(2, 1 - eBias);
    if (value * c >= 2)
      e++, c /= 2;
    if (e + eBias >= eMax)
      m = 0, e = eMax;
    else if (e + eBias >= 1)
      m = (value * c - 1) * Math.pow(2, mLen), e = e + eBias;
    else
      m = value * Math.pow(2, eBias - 1) * Math.pow(2, mLen), e = 0;
  }
  for (;mLen >= 8; buffer[offset + i] = m & 255, i += d, m /= 256, mLen -= 8)
    ;
  e = e << mLen | m, eLen += mLen;
  for (;eLen > 0; buffer[offset + i] = e & 255, i += d, e /= 256, eLen -= 8)
    ;
  buffer[offset + i - d] |= s * 128;
}
var customInspectSymbol = typeof Symbol === "function" && typeof Symbol.for === "function" ? Symbol.for("nodejs.util.inspect.custom") : null;
var INSPECT_MAX_BYTES = 50;
var kMaxLength = 2147483647;
var { btoa, atob, File, Blob } = globalThis;
function createBuffer(length) {
  if (length > kMaxLength)
    throw RangeError('The value "' + length + '" is invalid for option "size"');
  let buf = new Uint8Array(length);
  return Object.setPrototypeOf(buf, Buffer2.prototype), buf;
}
function E(sym, getMessage, Base) {
  return class extends Base {
    constructor() {
      super();
      Object.defineProperty(this, "message", { value: getMessage.apply(this, arguments), writable: true, configurable: true }), this.name = `${this.name} [${sym}]`, this.stack, delete this.name;
    }
    get code() {
      return sym;
    }
    set code(value) {
      Object.defineProperty(this, "code", { configurable: true, enumerable: true, value, writable: true });
    }
    toString() {
      return `${this.name} [${sym}]: ${this.message}`;
    }
  };
}
var ERR_BUFFER_OUT_OF_BOUNDS = E("ERR_BUFFER_OUT_OF_BOUNDS", function(name) {
  if (name)
    return `${name} is outside of buffer bounds`;
  return "Attempt to access memory outside buffer bounds";
}, RangeError);
var ERR_INVALID_ARG_TYPE = E("ERR_INVALID_ARG_TYPE", function(name, actual) {
  return `The "${name}" argument must be of type number. Received type ${typeof actual}`;
}, TypeError);
var ERR_OUT_OF_RANGE = E("ERR_OUT_OF_RANGE", function(str, range, input) {
  let msg = `The value of "${str}" is out of range.`, received = input;
  if (Number.isInteger(input) && Math.abs(input) > 4294967296)
    received = addNumericalSeparator(String(input));
  else if (typeof input === "bigint") {
    if (received = String(input), input > BigInt(2) ** BigInt(32) || input < -(BigInt(2) ** BigInt(32)))
      received = addNumericalSeparator(received);
    received += "n";
  }
  return msg += ` It must be ${range}. Received ${received}`, msg;
}, RangeError);
function Buffer2(arg, encodingOrOffset, length) {
  if (typeof arg === "number") {
    if (typeof encodingOrOffset === "string")
      throw TypeError('The "string" argument must be of type string. Received type number');
    return allocUnsafe(arg);
  }
  return from(arg, encodingOrOffset, length);
}
Object.defineProperty(Buffer2.prototype, "parent", { enumerable: true, get: function() {
  if (!Buffer2.isBuffer(this))
    return;
  return this.buffer;
} });
Object.defineProperty(Buffer2.prototype, "offset", { enumerable: true, get: function() {
  if (!Buffer2.isBuffer(this))
    return;
  return this.byteOffset;
} });
Buffer2.poolSize = 8192;
function from(value, encodingOrOffset, length) {
  if (typeof value === "string")
    return fromString(value, encodingOrOffset);
  if (ArrayBuffer.isView(value))
    return fromArrayView(value);
  if (value == null)
    throw TypeError("The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value);
  if (isInstance(value, ArrayBuffer) || value && isInstance(value.buffer, ArrayBuffer))
    return fromArrayBuffer(value, encodingOrOffset, length);
  if (typeof SharedArrayBuffer < "u" && (isInstance(value, SharedArrayBuffer) || value && isInstance(value.buffer, SharedArrayBuffer)))
    return fromArrayBuffer(value, encodingOrOffset, length);
  if (typeof value === "number")
    throw TypeError('The "value" argument must not be of type number. Received type number');
  let valueOf = value.valueOf && value.valueOf();
  if (valueOf != null && valueOf !== value)
    return Buffer2.from(valueOf, encodingOrOffset, length);
  let b = fromObject(value);
  if (b)
    return b;
  if (typeof Symbol < "u" && Symbol.toPrimitive != null && typeof value[Symbol.toPrimitive] === "function")
    return Buffer2.from(value[Symbol.toPrimitive]("string"), encodingOrOffset, length);
  throw TypeError("The first argument must be one of type string, Buffer, ArrayBuffer, Array, or Array-like Object. Received type " + typeof value);
}
Buffer2.from = function(value, encodingOrOffset, length) {
  return from(value, encodingOrOffset, length);
};
Object.setPrototypeOf(Buffer2.prototype, Uint8Array.prototype);
Object.setPrototypeOf(Buffer2, Uint8Array);
function assertSize(size) {
  if (typeof size !== "number")
    throw TypeError('"size" argument must be of type number');
  else if (size < 0)
    throw RangeError('The value "' + size + '" is invalid for option "size"');
}
function alloc(size, fill, encoding) {
  if (assertSize(size), size <= 0)
    return createBuffer(size);
  if (fill !== undefined)
    return typeof encoding === "string" ? createBuffer(size).fill(fill, encoding) : createBuffer(size).fill(fill);
  return createBuffer(size);
}
Buffer2.alloc = function(size, fill, encoding) {
  return alloc(size, fill, encoding);
};
function allocUnsafe(size) {
  return assertSize(size), createBuffer(size < 0 ? 0 : checked(size) | 0);
}
Buffer2.allocUnsafe = function(size) {
  return allocUnsafe(size);
};
Buffer2.allocUnsafeSlow = function(size) {
  return allocUnsafe(size);
};
function fromString(string, encoding) {
  if (typeof encoding !== "string" || encoding === "")
    encoding = "utf8";
  if (!Buffer2.isEncoding(encoding))
    throw TypeError("Unknown encoding: " + encoding);
  let length = byteLength(string, encoding) | 0, buf = createBuffer(length), actual = buf.write(string, encoding);
  if (actual !== length)
    buf = buf.slice(0, actual);
  return buf;
}
function fromArrayLike(array) {
  let length = array.length < 0 ? 0 : checked(array.length) | 0, buf = createBuffer(length);
  for (let i = 0;i < length; i += 1)
    buf[i] = array[i] & 255;
  return buf;
}
function fromArrayView(arrayView) {
  if (isInstance(arrayView, Uint8Array)) {
    let copy = new Uint8Array(arrayView);
    return fromArrayBuffer(copy.buffer, copy.byteOffset, copy.byteLength);
  }
  return fromArrayLike(arrayView);
}
function fromArrayBuffer(array, byteOffset, length) {
  if (byteOffset < 0 || array.byteLength < byteOffset)
    throw RangeError('"offset" is outside of buffer bounds');
  if (array.byteLength < byteOffset + (length || 0))
    throw RangeError('"length" is outside of buffer bounds');
  let buf;
  if (byteOffset === undefined && length === undefined)
    buf = new Uint8Array(array);
  else if (length === undefined)
    buf = new Uint8Array(array, byteOffset);
  else
    buf = new Uint8Array(array, byteOffset, length);
  return Object.setPrototypeOf(buf, Buffer2.prototype), buf;
}
function fromObject(obj) {
  if (Buffer2.isBuffer(obj)) {
    let len = checked(obj.length) | 0, buf = createBuffer(len);
    if (buf.length === 0)
      return buf;
    return obj.copy(buf, 0, 0, len), buf;
  }
  if (obj.length !== undefined) {
    if (typeof obj.length !== "number" || Number.isNaN(obj.length))
      return createBuffer(0);
    return fromArrayLike(obj);
  }
  if (obj.type === "Buffer" && Array.isArray(obj.data))
    return fromArrayLike(obj.data);
}
function checked(length) {
  if (length >= kMaxLength)
    throw RangeError("Attempt to allocate Buffer larger than maximum size: 0x" + kMaxLength.toString(16) + " bytes");
  return length | 0;
}
Buffer2.isBuffer = function(b) {
  return b != null && b._isBuffer === true && b !== Buffer2.prototype;
};
Buffer2.compare = function(a, b) {
  if (isInstance(a, Uint8Array))
    a = Buffer2.from(a, a.offset, a.byteLength);
  if (isInstance(b, Uint8Array))
    b = Buffer2.from(b, b.offset, b.byteLength);
  if (!Buffer2.isBuffer(a) || !Buffer2.isBuffer(b))
    throw TypeError('The "buf1", "buf2" arguments must be one of type Buffer or Uint8Array');
  if (a === b)
    return 0;
  let x = a.length, y = b.length;
  for (let i = 0, len = Math.min(x, y);i < len; ++i)
    if (a[i] !== b[i]) {
      x = a[i], y = b[i];
      break;
    }
  if (x < y)
    return -1;
  if (y < x)
    return 1;
  return 0;
};
Buffer2.isEncoding = function(encoding) {
  switch (String(encoding).toLowerCase()) {
    case "hex":
    case "utf8":
    case "utf-8":
    case "ascii":
    case "latin1":
    case "binary":
    case "base64":
    case "ucs2":
    case "ucs-2":
    case "utf16le":
    case "utf-16le":
      return true;
    default:
      return false;
  }
};
Buffer2.concat = function(list, length) {
  if (!Array.isArray(list))
    throw TypeError('"list" argument must be an Array of Buffers');
  if (list.length === 0)
    return Buffer2.alloc(0);
  let i;
  if (length === undefined) {
    length = 0;
    for (i = 0;i < list.length; ++i)
      length += list[i].length;
  }
  let buffer = Buffer2.allocUnsafe(length), pos = 0;
  for (i = 0;i < list.length; ++i) {
    let buf = list[i];
    if (isInstance(buf, Uint8Array))
      if (pos + buf.length > buffer.length) {
        if (!Buffer2.isBuffer(buf))
          buf = Buffer2.from(buf);
        buf.copy(buffer, pos);
      } else
        Uint8Array.prototype.set.call(buffer, buf, pos);
    else if (!Buffer2.isBuffer(buf))
      throw TypeError('"list" argument must be an Array of Buffers');
    else
      buf.copy(buffer, pos);
    pos += buf.length;
  }
  return buffer;
};
function byteLength(string, encoding) {
  if (Buffer2.isBuffer(string))
    return string.length;
  if (ArrayBuffer.isView(string) || isInstance(string, ArrayBuffer))
    return string.byteLength;
  if (typeof string !== "string")
    throw TypeError('The "string" argument must be one of type string, Buffer, or ArrayBuffer. Received type ' + typeof string);
  let len = string.length, mustMatch = arguments.length > 2 && arguments[2] === true;
  if (!mustMatch && len === 0)
    return 0;
  let loweredCase = false;
  for (;; )
    switch (encoding) {
      case "ascii":
      case "latin1":
      case "binary":
        return len;
      case "utf8":
      case "utf-8":
        return utf8ToBytes(string).length;
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return len * 2;
      case "hex":
        return len >>> 1;
      case "base64":
        return base64ToBytes(string).length;
      default:
        if (loweredCase)
          return mustMatch ? -1 : utf8ToBytes(string).length;
        encoding = ("" + encoding).toLowerCase(), loweredCase = true;
    }
}
Buffer2.byteLength = byteLength;
function slowToString(encoding, start, end) {
  let loweredCase = false;
  if (start === undefined || start < 0)
    start = 0;
  if (start > this.length)
    return "";
  if (end === undefined || end > this.length)
    end = this.length;
  if (end <= 0)
    return "";
  if (end >>>= 0, start >>>= 0, end <= start)
    return "";
  if (!encoding)
    encoding = "utf8";
  while (true)
    switch (encoding) {
      case "hex":
        return hexSlice(this, start, end);
      case "utf8":
      case "utf-8":
        return utf8Slice(this, start, end);
      case "ascii":
        return asciiSlice(this, start, end);
      case "latin1":
      case "binary":
        return latin1Slice(this, start, end);
      case "base64":
        return base64Slice(this, start, end);
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return utf16leSlice(this, start, end);
      default:
        if (loweredCase)
          throw TypeError("Unknown encoding: " + encoding);
        encoding = (encoding + "").toLowerCase(), loweredCase = true;
    }
}
Buffer2.prototype._isBuffer = true;
function swap(b, n, m) {
  let i = b[n];
  b[n] = b[m], b[m] = i;
}
Buffer2.prototype.swap16 = function() {
  let len = this.length;
  if (len % 2 !== 0)
    throw RangeError("Buffer size must be a multiple of 16-bits");
  for (let i = 0;i < len; i += 2)
    swap(this, i, i + 1);
  return this;
};
Buffer2.prototype.swap32 = function() {
  let len = this.length;
  if (len % 4 !== 0)
    throw RangeError("Buffer size must be a multiple of 32-bits");
  for (let i = 0;i < len; i += 4)
    swap(this, i, i + 3), swap(this, i + 1, i + 2);
  return this;
};
Buffer2.prototype.swap64 = function() {
  let len = this.length;
  if (len % 8 !== 0)
    throw RangeError("Buffer size must be a multiple of 64-bits");
  for (let i = 0;i < len; i += 8)
    swap(this, i, i + 7), swap(this, i + 1, i + 6), swap(this, i + 2, i + 5), swap(this, i + 3, i + 4);
  return this;
};
Buffer2.prototype.toString = function() {
  let length = this.length;
  if (length === 0)
    return "";
  if (arguments.length === 0)
    return utf8Slice(this, 0, length);
  return slowToString.apply(this, arguments);
};
Buffer2.prototype.toLocaleString = Buffer2.prototype.toString;
Buffer2.prototype.equals = function(b) {
  if (!Buffer2.isBuffer(b))
    throw TypeError("Argument must be a Buffer");
  if (this === b)
    return true;
  return Buffer2.compare(this, b) === 0;
};
Buffer2.prototype.inspect = function() {
  let str = "", max = INSPECT_MAX_BYTES;
  if (str = this.toString("hex", 0, max).replace(/(.{2})/g, "$1 ").trim(), this.length > max)
    str += " ... ";
  return "<Buffer " + str + ">";
};
if (customInspectSymbol)
  Buffer2.prototype[customInspectSymbol] = Buffer2.prototype.inspect;
Buffer2.prototype.compare = function(target, start, end, thisStart, thisEnd) {
  if (isInstance(target, Uint8Array))
    target = Buffer2.from(target, target.offset, target.byteLength);
  if (!Buffer2.isBuffer(target))
    throw TypeError('The "target" argument must be one of type Buffer or Uint8Array. Received type ' + typeof target);
  if (start === undefined)
    start = 0;
  if (end === undefined)
    end = target ? target.length : 0;
  if (thisStart === undefined)
    thisStart = 0;
  if (thisEnd === undefined)
    thisEnd = this.length;
  if (start < 0 || end > target.length || thisStart < 0 || thisEnd > this.length)
    throw RangeError("out of range index");
  if (thisStart >= thisEnd && start >= end)
    return 0;
  if (thisStart >= thisEnd)
    return -1;
  if (start >= end)
    return 1;
  if (start >>>= 0, end >>>= 0, thisStart >>>= 0, thisEnd >>>= 0, this === target)
    return 0;
  let x = thisEnd - thisStart, y = end - start, len = Math.min(x, y), thisCopy = this.slice(thisStart, thisEnd), targetCopy = target.slice(start, end);
  for (let i = 0;i < len; ++i)
    if (thisCopy[i] !== targetCopy[i]) {
      x = thisCopy[i], y = targetCopy[i];
      break;
    }
  if (x < y)
    return -1;
  if (y < x)
    return 1;
  return 0;
};
function bidirectionalIndexOf(buffer, val, byteOffset, encoding, dir) {
  if (buffer.length === 0)
    return -1;
  if (typeof byteOffset === "string")
    encoding = byteOffset, byteOffset = 0;
  else if (byteOffset > 2147483647)
    byteOffset = 2147483647;
  else if (byteOffset < -2147483648)
    byteOffset = -2147483648;
  if (byteOffset = +byteOffset, Number.isNaN(byteOffset))
    byteOffset = dir ? 0 : buffer.length - 1;
  if (byteOffset < 0)
    byteOffset = buffer.length + byteOffset;
  if (byteOffset >= buffer.length)
    if (dir)
      return -1;
    else
      byteOffset = buffer.length - 1;
  else if (byteOffset < 0)
    if (dir)
      byteOffset = 0;
    else
      return -1;
  if (typeof val === "string")
    val = Buffer2.from(val, encoding);
  if (Buffer2.isBuffer(val)) {
    if (val.length === 0)
      return -1;
    return arrayIndexOf(buffer, val, byteOffset, encoding, dir);
  } else if (typeof val === "number") {
    if (val = val & 255, typeof Uint8Array.prototype.indexOf === "function")
      if (dir)
        return Uint8Array.prototype.indexOf.call(buffer, val, byteOffset);
      else
        return Uint8Array.prototype.lastIndexOf.call(buffer, val, byteOffset);
    return arrayIndexOf(buffer, [val], byteOffset, encoding, dir);
  }
  throw TypeError("val must be string, number or Buffer");
}
function arrayIndexOf(arr, val, byteOffset, encoding, dir) {
  let indexSize = 1, arrLength = arr.length, valLength = val.length;
  if (encoding !== undefined) {
    if (encoding = String(encoding).toLowerCase(), encoding === "ucs2" || encoding === "ucs-2" || encoding === "utf16le" || encoding === "utf-16le") {
      if (arr.length < 2 || val.length < 2)
        return -1;
      indexSize = 2, arrLength /= 2, valLength /= 2, byteOffset /= 2;
    }
  }
  function read(buf, i) {
    if (indexSize === 1)
      return buf[i];
    else
      return buf.readUInt16BE(i * indexSize);
  }
  let i;
  if (dir) {
    let foundIndex = -1;
    for (i = byteOffset;i < arrLength; i++)
      if (read(arr, i) === read(val, foundIndex === -1 ? 0 : i - foundIndex)) {
        if (foundIndex === -1)
          foundIndex = i;
        if (i - foundIndex + 1 === valLength)
          return foundIndex * indexSize;
      } else {
        if (foundIndex !== -1)
          i -= i - foundIndex;
        foundIndex = -1;
      }
  } else {
    if (byteOffset + valLength > arrLength)
      byteOffset = arrLength - valLength;
    for (i = byteOffset;i >= 0; i--) {
      let found = true;
      for (let j = 0;j < valLength; j++)
        if (read(arr, i + j) !== read(val, j)) {
          found = false;
          break;
        }
      if (found)
        return i;
    }
  }
  return -1;
}
Buffer2.prototype.includes = function(val, byteOffset, encoding) {
  return this.indexOf(val, byteOffset, encoding) !== -1;
};
Buffer2.prototype.indexOf = function(val, byteOffset, encoding) {
  return bidirectionalIndexOf(this, val, byteOffset, encoding, true);
};
Buffer2.prototype.lastIndexOf = function(val, byteOffset, encoding) {
  return bidirectionalIndexOf(this, val, byteOffset, encoding, false);
};
function hexWrite(buf, string, offset, length) {
  offset = Number(offset) || 0;
  let remaining = buf.length - offset;
  if (!length)
    length = remaining;
  else if (length = Number(length), length > remaining)
    length = remaining;
  let strLen = string.length;
  if (length > strLen / 2)
    length = strLen / 2;
  let i;
  for (i = 0;i < length; ++i) {
    let parsed = parseInt(string.substr(i * 2, 2), 16);
    if (Number.isNaN(parsed))
      return i;
    buf[offset + i] = parsed;
  }
  return i;
}
function utf8Write(buf, string, offset, length) {
  return blitBuffer(utf8ToBytes(string, buf.length - offset), buf, offset, length);
}
function asciiWrite(buf, string, offset, length) {
  return blitBuffer(asciiToBytes(string), buf, offset, length);
}
function base64Write(buf, string, offset, length) {
  return blitBuffer(base64ToBytes(string), buf, offset, length);
}
function ucs2Write(buf, string, offset, length) {
  return blitBuffer(utf16leToBytes(string, buf.length - offset), buf, offset, length);
}
Buffer2.prototype.write = function(string, offset, length, encoding) {
  if (offset === undefined)
    encoding = "utf8", length = this.length, offset = 0;
  else if (length === undefined && typeof offset === "string")
    encoding = offset, length = this.length, offset = 0;
  else if (isFinite(offset))
    if (offset = offset >>> 0, isFinite(length)) {
      if (length = length >>> 0, encoding === undefined)
        encoding = "utf8";
    } else
      encoding = length, length = undefined;
  else
    throw Error("Buffer.write(string, encoding, offset[, length]) is no longer supported");
  let remaining = this.length - offset;
  if (length === undefined || length > remaining)
    length = remaining;
  if (string.length > 0 && (length < 0 || offset < 0) || offset > this.length)
    throw RangeError("Attempt to write outside buffer bounds");
  if (!encoding)
    encoding = "utf8";
  let loweredCase = false;
  for (;; )
    switch (encoding) {
      case "hex":
        return hexWrite(this, string, offset, length);
      case "utf8":
      case "utf-8":
        return utf8Write(this, string, offset, length);
      case "ascii":
      case "latin1":
      case "binary":
        return asciiWrite(this, string, offset, length);
      case "base64":
        return base64Write(this, string, offset, length);
      case "ucs2":
      case "ucs-2":
      case "utf16le":
      case "utf-16le":
        return ucs2Write(this, string, offset, length);
      default:
        if (loweredCase)
          throw TypeError("Unknown encoding: " + encoding);
        encoding = ("" + encoding).toLowerCase(), loweredCase = true;
    }
};
Buffer2.prototype.toJSON = function() {
  return { type: "Buffer", data: Array.prototype.slice.call(this._arr || this, 0) };
};
function base64Slice(buf, start, end) {
  if (start === 0 && end === buf.length)
    return fromByteArray(buf);
  else
    return fromByteArray(buf.slice(start, end));
}
function utf8Slice(buf, start, end) {
  end = Math.min(buf.length, end);
  let res = [], i = start;
  while (i < end) {
    let firstByte = buf[i], codePoint = null, bytesPerSequence = firstByte > 239 ? 4 : firstByte > 223 ? 3 : firstByte > 191 ? 2 : 1;
    if (i + bytesPerSequence <= end) {
      let secondByte, thirdByte, fourthByte, tempCodePoint;
      switch (bytesPerSequence) {
        case 1:
          if (firstByte < 128)
            codePoint = firstByte;
          break;
        case 2:
          if (secondByte = buf[i + 1], (secondByte & 192) === 128) {
            if (tempCodePoint = (firstByte & 31) << 6 | secondByte & 63, tempCodePoint > 127)
              codePoint = tempCodePoint;
          }
          break;
        case 3:
          if (secondByte = buf[i + 1], thirdByte = buf[i + 2], (secondByte & 192) === 128 && (thirdByte & 192) === 128) {
            if (tempCodePoint = (firstByte & 15) << 12 | (secondByte & 63) << 6 | thirdByte & 63, tempCodePoint > 2047 && (tempCodePoint < 55296 || tempCodePoint > 57343))
              codePoint = tempCodePoint;
          }
          break;
        case 4:
          if (secondByte = buf[i + 1], thirdByte = buf[i + 2], fourthByte = buf[i + 3], (secondByte & 192) === 128 && (thirdByte & 192) === 128 && (fourthByte & 192) === 128) {
            if (tempCodePoint = (firstByte & 15) << 18 | (secondByte & 63) << 12 | (thirdByte & 63) << 6 | fourthByte & 63, tempCodePoint > 65535 && tempCodePoint < 1114112)
              codePoint = tempCodePoint;
          }
      }
    }
    if (codePoint === null)
      codePoint = 65533, bytesPerSequence = 1;
    else if (codePoint > 65535)
      codePoint -= 65536, res.push(codePoint >>> 10 & 1023 | 55296), codePoint = 56320 | codePoint & 1023;
    res.push(codePoint), i += bytesPerSequence;
  }
  return decodeCodePointsArray(res);
}
var MAX_ARGUMENTS_LENGTH = 4096;
function decodeCodePointsArray(codePoints) {
  let len = codePoints.length;
  if (len <= MAX_ARGUMENTS_LENGTH)
    return String.fromCharCode.apply(String, codePoints);
  let res = "", i = 0;
  while (i < len)
    res += String.fromCharCode.apply(String, codePoints.slice(i, i += MAX_ARGUMENTS_LENGTH));
  return res;
}
function asciiSlice(buf, start, end) {
  let ret = "";
  end = Math.min(buf.length, end);
  for (let i = start;i < end; ++i)
    ret += String.fromCharCode(buf[i] & 127);
  return ret;
}
function latin1Slice(buf, start, end) {
  let ret = "";
  end = Math.min(buf.length, end);
  for (let i = start;i < end; ++i)
    ret += String.fromCharCode(buf[i]);
  return ret;
}
function hexSlice(buf, start, end) {
  let len = buf.length;
  if (!start || start < 0)
    start = 0;
  if (!end || end < 0 || end > len)
    end = len;
  let out = "";
  for (let i = start;i < end; ++i)
    out += hexSliceLookupTable[buf[i]];
  return out;
}
function utf16leSlice(buf, start, end) {
  let bytes = buf.slice(start, end), res = "";
  for (let i = 0;i < bytes.length - 1; i += 2)
    res += String.fromCharCode(bytes[i] + bytes[i + 1] * 256);
  return res;
}
Buffer2.prototype.slice = function(start, end) {
  let len = this.length;
  if (start = ~~start, end = end === undefined ? len : ~~end, start < 0) {
    if (start += len, start < 0)
      start = 0;
  } else if (start > len)
    start = len;
  if (end < 0) {
    if (end += len, end < 0)
      end = 0;
  } else if (end > len)
    end = len;
  if (end < start)
    end = start;
  let newBuf = this.subarray(start, end);
  return Object.setPrototypeOf(newBuf, Buffer2.prototype), newBuf;
};
function checkOffset(offset, ext, length) {
  if (offset % 1 !== 0 || offset < 0)
    throw RangeError("offset is not uint");
  if (offset + ext > length)
    throw RangeError("Trying to access beyond buffer length");
}
Buffer2.prototype.readUintLE = Buffer2.prototype.readUIntLE = function(offset, byteLength, noAssert) {
  if (offset = offset >>> 0, byteLength = byteLength >>> 0, !noAssert)
    checkOffset(offset, byteLength, this.length);
  let val = this[offset], mul = 1, i = 0;
  while (++i < byteLength && (mul *= 256))
    val += this[offset + i] * mul;
  return val;
};
Buffer2.prototype.readUintBE = Buffer2.prototype.readUIntBE = function(offset, byteLength, noAssert) {
  if (offset = offset >>> 0, byteLength = byteLength >>> 0, !noAssert)
    checkOffset(offset, byteLength, this.length);
  let val = this[offset + --byteLength], mul = 1;
  while (byteLength > 0 && (mul *= 256))
    val += this[offset + --byteLength] * mul;
  return val;
};
Buffer2.prototype.readUint8 = Buffer2.prototype.readUInt8 = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 1, this.length);
  return this[offset];
};
Buffer2.prototype.readUint16LE = Buffer2.prototype.readUInt16LE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 2, this.length);
  return this[offset] | this[offset + 1] << 8;
};
Buffer2.prototype.readUint16BE = Buffer2.prototype.readUInt16BE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 2, this.length);
  return this[offset] << 8 | this[offset + 1];
};
Buffer2.prototype.readUint32LE = Buffer2.prototype.readUInt32LE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 4, this.length);
  return (this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16) + this[offset + 3] * 16777216;
};
Buffer2.prototype.readUint32BE = Buffer2.prototype.readUInt32BE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 4, this.length);
  return this[offset] * 16777216 + (this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3]);
};
Buffer2.prototype.readBigUInt64LE = defineBigIntMethod(function(offset) {
  offset = offset >>> 0, validateNumber(offset, "offset");
  let first = this[offset], last = this[offset + 7];
  if (first === undefined || last === undefined)
    boundsError(offset, this.length - 8);
  let lo = first + this[++offset] * 256 + this[++offset] * 65536 + this[++offset] * 16777216, hi = this[++offset] + this[++offset] * 256 + this[++offset] * 65536 + last * 16777216;
  return BigInt(lo) + (BigInt(hi) << BigInt(32));
});
Buffer2.prototype.readBigUInt64BE = defineBigIntMethod(function(offset) {
  offset = offset >>> 0, validateNumber(offset, "offset");
  let first = this[offset], last = this[offset + 7];
  if (first === undefined || last === undefined)
    boundsError(offset, this.length - 8);
  let hi = first * 16777216 + this[++offset] * 65536 + this[++offset] * 256 + this[++offset], lo = this[++offset] * 16777216 + this[++offset] * 65536 + this[++offset] * 256 + last;
  return (BigInt(hi) << BigInt(32)) + BigInt(lo);
});
Buffer2.prototype.readIntLE = function(offset, byteLength, noAssert) {
  if (offset = offset >>> 0, byteLength = byteLength >>> 0, !noAssert)
    checkOffset(offset, byteLength, this.length);
  let val = this[offset], mul = 1, i = 0;
  while (++i < byteLength && (mul *= 256))
    val += this[offset + i] * mul;
  if (mul *= 128, val >= mul)
    val -= Math.pow(2, 8 * byteLength);
  return val;
};
Buffer2.prototype.readIntBE = function(offset, byteLength, noAssert) {
  if (offset = offset >>> 0, byteLength = byteLength >>> 0, !noAssert)
    checkOffset(offset, byteLength, this.length);
  let i = byteLength, mul = 1, val = this[offset + --i];
  while (i > 0 && (mul *= 256))
    val += this[offset + --i] * mul;
  if (mul *= 128, val >= mul)
    val -= Math.pow(2, 8 * byteLength);
  return val;
};
Buffer2.prototype.readInt8 = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 1, this.length);
  if (!(this[offset] & 128))
    return this[offset];
  return (255 - this[offset] + 1) * -1;
};
Buffer2.prototype.readInt16LE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 2, this.length);
  let val = this[offset] | this[offset + 1] << 8;
  return val & 32768 ? val | 4294901760 : val;
};
Buffer2.prototype.readInt16BE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 2, this.length);
  let val = this[offset + 1] | this[offset] << 8;
  return val & 32768 ? val | 4294901760 : val;
};
Buffer2.prototype.readInt32LE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 4, this.length);
  return this[offset] | this[offset + 1] << 8 | this[offset + 2] << 16 | this[offset + 3] << 24;
};
Buffer2.prototype.readInt32BE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 4, this.length);
  return this[offset] << 24 | this[offset + 1] << 16 | this[offset + 2] << 8 | this[offset + 3];
};
Buffer2.prototype.readBigInt64LE = defineBigIntMethod(function(offset) {
  offset = offset >>> 0, validateNumber(offset, "offset");
  let first = this[offset], last = this[offset + 7];
  if (first === undefined || last === undefined)
    boundsError(offset, this.length - 8);
  let val = this[offset + 4] + this[offset + 5] * 256 + this[offset + 6] * 65536 + (last << 24);
  return (BigInt(val) << BigInt(32)) + BigInt(first + this[++offset] * 256 + this[++offset] * 65536 + this[++offset] * 16777216);
});
Buffer2.prototype.readBigInt64BE = defineBigIntMethod(function(offset) {
  offset = offset >>> 0, validateNumber(offset, "offset");
  let first = this[offset], last = this[offset + 7];
  if (first === undefined || last === undefined)
    boundsError(offset, this.length - 8);
  let val = (first << 24) + this[++offset] * 65536 + this[++offset] * 256 + this[++offset];
  return (BigInt(val) << BigInt(32)) + BigInt(this[++offset] * 16777216 + this[++offset] * 65536 + this[++offset] * 256 + last);
});
Buffer2.prototype.readFloatLE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 4, this.length);
  return read(this, offset, true, 23, 4);
};
Buffer2.prototype.readFloatBE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 4, this.length);
  return read(this, offset, false, 23, 4);
};
Buffer2.prototype.readDoubleLE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 8, this.length);
  return read(this, offset, true, 52, 8);
};
Buffer2.prototype.readDoubleBE = function(offset, noAssert) {
  if (offset = offset >>> 0, !noAssert)
    checkOffset(offset, 8, this.length);
  return read(this, offset, false, 52, 8);
};
function checkInt(buf, value, offset, ext, max, min) {
  if (!Buffer2.isBuffer(buf))
    throw TypeError('"buffer" argument must be a Buffer instance');
  if (value > max || value < min)
    throw RangeError('"value" argument is out of bounds');
  if (offset + ext > buf.length)
    throw RangeError("Index out of range");
}
Buffer2.prototype.writeUintLE = Buffer2.prototype.writeUIntLE = function(value, offset, byteLength, noAssert) {
  if (value = +value, offset = offset >>> 0, byteLength = byteLength >>> 0, !noAssert) {
    let maxBytes = Math.pow(2, 8 * byteLength) - 1;
    checkInt(this, value, offset, byteLength, maxBytes, 0);
  }
  let mul = 1, i = 0;
  this[offset] = value & 255;
  while (++i < byteLength && (mul *= 256))
    this[offset + i] = value / mul & 255;
  return offset + byteLength;
};
Buffer2.prototype.writeUintBE = Buffer2.prototype.writeUIntBE = function(value, offset, byteLength, noAssert) {
  if (value = +value, offset = offset >>> 0, byteLength = byteLength >>> 0, !noAssert) {
    let maxBytes = Math.pow(2, 8 * byteLength) - 1;
    checkInt(this, value, offset, byteLength, maxBytes, 0);
  }
  let i = byteLength - 1, mul = 1;
  this[offset + i] = value & 255;
  while (--i >= 0 && (mul *= 256))
    this[offset + i] = value / mul & 255;
  return offset + byteLength;
};
Buffer2.prototype.writeUint8 = Buffer2.prototype.writeUInt8 = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 1, 255, 0);
  return this[offset] = value & 255, offset + 1;
};
Buffer2.prototype.writeUint16LE = Buffer2.prototype.writeUInt16LE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 2, 65535, 0);
  return this[offset] = value & 255, this[offset + 1] = value >>> 8, offset + 2;
};
Buffer2.prototype.writeUint16BE = Buffer2.prototype.writeUInt16BE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 2, 65535, 0);
  return this[offset] = value >>> 8, this[offset + 1] = value & 255, offset + 2;
};
Buffer2.prototype.writeUint32LE = Buffer2.prototype.writeUInt32LE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 4, 4294967295, 0);
  return this[offset + 3] = value >>> 24, this[offset + 2] = value >>> 16, this[offset + 1] = value >>> 8, this[offset] = value & 255, offset + 4;
};
Buffer2.prototype.writeUint32BE = Buffer2.prototype.writeUInt32BE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 4, 4294967295, 0);
  return this[offset] = value >>> 24, this[offset + 1] = value >>> 16, this[offset + 2] = value >>> 8, this[offset + 3] = value & 255, offset + 4;
};
function wrtBigUInt64LE(buf, value, offset, min, max) {
  checkIntBI(value, min, max, buf, offset, 7);
  let lo = Number(value & BigInt(4294967295));
  buf[offset++] = lo, lo = lo >> 8, buf[offset++] = lo, lo = lo >> 8, buf[offset++] = lo, lo = lo >> 8, buf[offset++] = lo;
  let hi = Number(value >> BigInt(32) & BigInt(4294967295));
  return buf[offset++] = hi, hi = hi >> 8, buf[offset++] = hi, hi = hi >> 8, buf[offset++] = hi, hi = hi >> 8, buf[offset++] = hi, offset;
}
function wrtBigUInt64BE(buf, value, offset, min, max) {
  checkIntBI(value, min, max, buf, offset, 7);
  let lo = Number(value & BigInt(4294967295));
  buf[offset + 7] = lo, lo = lo >> 8, buf[offset + 6] = lo, lo = lo >> 8, buf[offset + 5] = lo, lo = lo >> 8, buf[offset + 4] = lo;
  let hi = Number(value >> BigInt(32) & BigInt(4294967295));
  return buf[offset + 3] = hi, hi = hi >> 8, buf[offset + 2] = hi, hi = hi >> 8, buf[offset + 1] = hi, hi = hi >> 8, buf[offset] = hi, offset + 8;
}
Buffer2.prototype.writeBigUInt64LE = defineBigIntMethod(function(value, offset = 0) {
  return wrtBigUInt64LE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
});
Buffer2.prototype.writeBigUInt64BE = defineBigIntMethod(function(value, offset = 0) {
  return wrtBigUInt64BE(this, value, offset, BigInt(0), BigInt("0xffffffffffffffff"));
});
Buffer2.prototype.writeIntLE = function(value, offset, byteLength, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert) {
    let limit = Math.pow(2, 8 * byteLength - 1);
    checkInt(this, value, offset, byteLength, limit - 1, -limit);
  }
  let i = 0, mul = 1, sub = 0;
  this[offset] = value & 255;
  while (++i < byteLength && (mul *= 256)) {
    if (value < 0 && sub === 0 && this[offset + i - 1] !== 0)
      sub = 1;
    this[offset + i] = (value / mul >> 0) - sub & 255;
  }
  return offset + byteLength;
};
Buffer2.prototype.writeIntBE = function(value, offset, byteLength, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert) {
    let limit = Math.pow(2, 8 * byteLength - 1);
    checkInt(this, value, offset, byteLength, limit - 1, -limit);
  }
  let i = byteLength - 1, mul = 1, sub = 0;
  this[offset + i] = value & 255;
  while (--i >= 0 && (mul *= 256)) {
    if (value < 0 && sub === 0 && this[offset + i + 1] !== 0)
      sub = 1;
    this[offset + i] = (value / mul >> 0) - sub & 255;
  }
  return offset + byteLength;
};
Buffer2.prototype.writeInt8 = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 1, 127, -128);
  if (value < 0)
    value = 255 + value + 1;
  return this[offset] = value & 255, offset + 1;
};
Buffer2.prototype.writeInt16LE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 2, 32767, -32768);
  return this[offset] = value & 255, this[offset + 1] = value >>> 8, offset + 2;
};
Buffer2.prototype.writeInt16BE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 2, 32767, -32768);
  return this[offset] = value >>> 8, this[offset + 1] = value & 255, offset + 2;
};
Buffer2.prototype.writeInt32LE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 4, 2147483647, -2147483648);
  return this[offset] = value & 255, this[offset + 1] = value >>> 8, this[offset + 2] = value >>> 16, this[offset + 3] = value >>> 24, offset + 4;
};
Buffer2.prototype.writeInt32BE = function(value, offset, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkInt(this, value, offset, 4, 2147483647, -2147483648);
  if (value < 0)
    value = 4294967295 + value + 1;
  return this[offset] = value >>> 24, this[offset + 1] = value >>> 16, this[offset + 2] = value >>> 8, this[offset + 3] = value & 255, offset + 4;
};
Buffer2.prototype.writeBigInt64LE = defineBigIntMethod(function(value, offset = 0) {
  return wrtBigUInt64LE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
});
Buffer2.prototype.writeBigInt64BE = defineBigIntMethod(function(value, offset = 0) {
  return wrtBigUInt64BE(this, value, offset, -BigInt("0x8000000000000000"), BigInt("0x7fffffffffffffff"));
});
function checkIEEE754(buf, value, offset, ext, max, min) {
  if (offset + ext > buf.length)
    throw RangeError("Index out of range");
  if (offset < 0)
    throw RangeError("Index out of range");
}
function writeFloat(buf, value, offset, littleEndian, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkIEEE754(buf, value, offset, 4, 340282346638528860000000000000000000000, -340282346638528860000000000000000000000);
  return write(buf, value, offset, littleEndian, 23, 4), offset + 4;
}
Buffer2.prototype.writeFloatLE = function(value, offset, noAssert) {
  return writeFloat(this, value, offset, true, noAssert);
};
Buffer2.prototype.writeFloatBE = function(value, offset, noAssert) {
  return writeFloat(this, value, offset, false, noAssert);
};
function writeDouble(buf, value, offset, littleEndian, noAssert) {
  if (value = +value, offset = offset >>> 0, !noAssert)
    checkIEEE754(buf, value, offset, 8, 179769313486231570000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000, -179769313486231570000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000);
  return write(buf, value, offset, littleEndian, 52, 8), offset + 8;
}
Buffer2.prototype.writeDoubleLE = function(value, offset, noAssert) {
  return writeDouble(this, value, offset, true, noAssert);
};
Buffer2.prototype.writeDoubleBE = function(value, offset, noAssert) {
  return writeDouble(this, value, offset, false, noAssert);
};
Buffer2.prototype.copy = function(target, targetStart, start, end) {
  if (!Buffer2.isBuffer(target))
    throw TypeError("argument should be a Buffer");
  if (!start)
    start = 0;
  if (!end && end !== 0)
    end = this.length;
  if (targetStart >= target.length)
    targetStart = target.length;
  if (!targetStart)
    targetStart = 0;
  if (end > 0 && end < start)
    end = start;
  if (end === start)
    return 0;
  if (target.length === 0 || this.length === 0)
    return 0;
  if (targetStart < 0)
    throw RangeError("targetStart out of bounds");
  if (start < 0 || start >= this.length)
    throw RangeError("Index out of range");
  if (end < 0)
    throw RangeError("sourceEnd out of bounds");
  if (end > this.length)
    end = this.length;
  if (target.length - targetStart < end - start)
    end = target.length - targetStart + start;
  let len = end - start;
  if (this === target && typeof Uint8Array.prototype.copyWithin === "function")
    this.copyWithin(targetStart, start, end);
  else
    Uint8Array.prototype.set.call(target, this.subarray(start, end), targetStart);
  return len;
};
Buffer2.prototype.fill = function(val, start, end, encoding) {
  if (typeof val === "string") {
    if (typeof start === "string")
      encoding = start, start = 0, end = this.length;
    else if (typeof end === "string")
      encoding = end, end = this.length;
    if (encoding !== undefined && typeof encoding !== "string")
      throw TypeError("encoding must be a string");
    if (typeof encoding === "string" && !Buffer2.isEncoding(encoding))
      throw TypeError("Unknown encoding: " + encoding);
    if (val.length === 1) {
      let code = val.charCodeAt(0);
      if (encoding === "utf8" && code < 128 || encoding === "latin1")
        val = code;
    }
  } else if (typeof val === "number")
    val = val & 255;
  else if (typeof val === "boolean")
    val = Number(val);
  if (start < 0 || this.length < start || this.length < end)
    throw RangeError("Out of range index");
  if (end <= start)
    return this;
  if (start = start >>> 0, end = end === undefined ? this.length : end >>> 0, !val)
    val = 0;
  let i;
  if (typeof val === "number")
    for (i = start;i < end; ++i)
      this[i] = val;
  else {
    let bytes = Buffer2.isBuffer(val) ? val : Buffer2.from(val, encoding), len = bytes.length;
    if (len === 0)
      throw TypeError('The value "' + val + '" is invalid for argument "value"');
    for (i = 0;i < end - start; ++i)
      this[i + start] = bytes[i % len];
  }
  return this;
};
function addNumericalSeparator(val) {
  let res = "", i = val.length, start = val[0] === "-" ? 1 : 0;
  for (;i >= start + 4; i -= 3)
    res = `_${val.slice(i - 3, i)}${res}`;
  return `${val.slice(0, i)}${res}`;
}
function checkBounds(buf, offset, byteLength) {
  if (validateNumber(offset, "offset"), buf[offset] === undefined || buf[offset + byteLength] === undefined)
    boundsError(offset, buf.length - (byteLength + 1));
}
function checkIntBI(value, min, max, buf, offset, byteLength) {
  if (value > max || value < min) {
    let n = typeof min === "bigint" ? "n" : "", range;
    if (byteLength > 3)
      if (min === 0 || min === BigInt(0))
        range = `>= 0${n} and < 2${n} ** ${(byteLength + 1) * 8}${n}`;
      else
        range = `>= -(2${n} ** ${(byteLength + 1) * 8 - 1}${n}) and < 2 ** ${(byteLength + 1) * 8 - 1}${n}`;
    else
      range = `>= ${min}${n} and <= ${max}${n}`;
    throw new ERR_OUT_OF_RANGE("value", range, value);
  }
  checkBounds(buf, offset, byteLength);
}
function validateNumber(value, name) {
  if (typeof value !== "number")
    throw new ERR_INVALID_ARG_TYPE(name, "number", value);
}
function boundsError(value, length, type) {
  if (Math.floor(value) !== value)
    throw validateNumber(value, type), new ERR_OUT_OF_RANGE(type || "offset", "an integer", value);
  if (length < 0)
    throw new ERR_BUFFER_OUT_OF_BOUNDS;
  throw new ERR_OUT_OF_RANGE(type || "offset", `>= ${type ? 1 : 0} and <= ${length}`, value);
}
var INVALID_BASE64_RE = /[^+/0-9A-Za-z-_]/g;
function base64clean(str) {
  if (str = str.split("=")[0], str = str.trim().replace(INVALID_BASE64_RE, ""), str.length < 2)
    return "";
  while (str.length % 4 !== 0)
    str = str + "=";
  return str;
}
function utf8ToBytes(string, units) {
  units = units || 1 / 0;
  let codePoint, length = string.length, leadSurrogate = null, bytes = [];
  for (let i = 0;i < length; ++i) {
    if (codePoint = string.charCodeAt(i), codePoint > 55295 && codePoint < 57344) {
      if (!leadSurrogate) {
        if (codePoint > 56319) {
          if ((units -= 3) > -1)
            bytes.push(239, 191, 189);
          continue;
        } else if (i + 1 === length) {
          if ((units -= 3) > -1)
            bytes.push(239, 191, 189);
          continue;
        }
        leadSurrogate = codePoint;
        continue;
      }
      if (codePoint < 56320) {
        if ((units -= 3) > -1)
          bytes.push(239, 191, 189);
        leadSurrogate = codePoint;
        continue;
      }
      codePoint = (leadSurrogate - 55296 << 10 | codePoint - 56320) + 65536;
    } else if (leadSurrogate) {
      if ((units -= 3) > -1)
        bytes.push(239, 191, 189);
    }
    if (leadSurrogate = null, codePoint < 128) {
      if ((units -= 1) < 0)
        break;
      bytes.push(codePoint);
    } else if (codePoint < 2048) {
      if ((units -= 2) < 0)
        break;
      bytes.push(codePoint >> 6 | 192, codePoint & 63 | 128);
    } else if (codePoint < 65536) {
      if ((units -= 3) < 0)
        break;
      bytes.push(codePoint >> 12 | 224, codePoint >> 6 & 63 | 128, codePoint & 63 | 128);
    } else if (codePoint < 1114112) {
      if ((units -= 4) < 0)
        break;
      bytes.push(codePoint >> 18 | 240, codePoint >> 12 & 63 | 128, codePoint >> 6 & 63 | 128, codePoint & 63 | 128);
    } else
      throw Error("Invalid code point");
  }
  return bytes;
}
function asciiToBytes(str) {
  let byteArray = [];
  for (let i = 0;i < str.length; ++i)
    byteArray.push(str.charCodeAt(i) & 255);
  return byteArray;
}
function utf16leToBytes(str, units) {
  let c, hi, lo, byteArray = [];
  for (let i = 0;i < str.length; ++i) {
    if ((units -= 2) < 0)
      break;
    c = str.charCodeAt(i), hi = c >> 8, lo = c % 256, byteArray.push(lo), byteArray.push(hi);
  }
  return byteArray;
}
function base64ToBytes(str) {
  return toByteArray(base64clean(str));
}
function blitBuffer(src, dst, offset, length) {
  let i;
  for (i = 0;i < length; ++i) {
    if (i + offset >= dst.length || i >= src.length)
      break;
    dst[i + offset] = src[i];
  }
  return i;
}
function isInstance(obj, type) {
  return obj instanceof type || obj != null && obj.constructor != null && obj.constructor.name != null && obj.constructor.name === type.name;
}
var hexSliceLookupTable = function() {
  let table = Array(256);
  for (let i = 0;i < 16; ++i) {
    let i16 = i * 16;
    for (let j = 0;j < 16; ++j)
      table[i16 + j] = "0123456789abcdef"[i] + "0123456789abcdef"[j];
  }
  return table;
}();
function defineBigIntMethod(fn) {
  return typeof BigInt > "u" ? BufferBigIntNotDefined : fn;
}
function BufferBigIntNotDefined() {
  throw Error("BigInt not supported");
}
function notimpl(name) {
  return () => {
    throw Error(name + " is not implemented for node:buffer browser polyfill");
  };
}
var resolveObjectURL = notimpl("resolveObjectURL");
var isUtf8 = notimpl("isUtf8");
var transcode = notimpl("transcode");

// ../ref/attack-shark-x11-driver/src/types.ts
var ConnectionMode;
((ConnectionMode) => {
  ConnectionMode[ConnectionMode["Wireless"] = 64096] = "Wireless";
  ConnectionMode[ConnectionMode["Wired"] = 64085] = "Wired";
})(ConnectionMode ||= {});
var Button;
((Button) => {
  Button[Button["LEFT"] = 0] = "LEFT";
  Button[Button["RIGHT"] = 1] = "RIGHT";
  Button[Button["MIDDLE"] = 2] = "MIDDLE";
  Button[Button["FORWARD"] = 3] = "FORWARD";
  Button[Button["BACKWARD"] = 4] = "BACKWARD";
  Button[Button["DPI"] = 5] = "DPI";
  Button[Button["SCROLL_UP"] = 6] = "SCROLL_UP";
  Button[Button["SCROLL_DOWN"] = 7] = "SCROLL_DOWN";
})(Button ||= {});
var ReportId;
((ReportId) => {
  ReportId[ReportId["DPI"] = 4] = "DPI";
  ReportId[ReportId["POLLING_RATE"] = 6] = "POLLING_RATE";
  ReportId[ReportId["LIGHTING_SETTINGS"] = 5] = "LIGHTING_SETTINGS";
  ReportId[ReportId["BUTTON_MAPPING"] = 8] = "BUTTON_MAPPING";
  ReportId[ReportId["MACRO"] = 9] = "MACRO";
  ReportId[ReportId["DEVICE_VERSION"] = 11] = "DEVICE_VERSION";
  ReportId[ReportId["PERMISSION_COMMAND"] = 160] = "PERMISSION_COMMAND";
  ReportId[ReportId["WAKE_UP_MODE"] = 7] = "WAKE_UP_MODE";
  ReportId[ReportId["PROFILE"] = 10] = "PROFILE";
  ReportId[ReportId["PROFILE_SETTING"] = 12] = "PROFILE_SETTING";
})(ReportId ||= {});
var ReportPacketLength;
((ReportPacketLength) => {
  ReportPacketLength[ReportPacketLength["DPI"] = 56] = "DPI";
  ReportPacketLength[ReportPacketLength["POLLING_RATE"] = 9] = "POLLING_RATE";
  ReportPacketLength[ReportPacketLength["LIGHTING_SETTINGS"] = 15] = "LIGHTING_SETTINGS";
  ReportPacketLength[ReportPacketLength["BUTTON_MAPPING"] = 59] = "BUTTON_MAPPING";
  ReportPacketLength[ReportPacketLength["MACRO"] = 64] = "MACRO";
  ReportPacketLength[ReportPacketLength["DEVICE_VERSION"] = 8] = "DEVICE_VERSION";
  ReportPacketLength[ReportPacketLength["PROFILE"] = 128] = "PROFILE";
  ReportPacketLength[ReportPacketLength["PROFILE_SETTING"] = 10] = "PROFILE_SETTING";
})(ReportPacketLength ||= {});
var ReportReadLength;
((ReportReadLength) => {
  ReportReadLength[ReportReadLength["DPI"] = 56] = "DPI";
  ReportReadLength[ReportReadLength["POLLING_RATE"] = 9] = "POLLING_RATE";
  ReportReadLength[ReportReadLength["LIGHTING_SETTINGS"] = 15] = "LIGHTING_SETTINGS";
  ReportReadLength[ReportReadLength["BUTTON_MAPPING"] = 59] = "BUTTON_MAPPING";
  ReportReadLength[ReportReadLength["MACRO"] = 131] = "MACRO";
  ReportReadLength[ReportReadLength["DEVICE_VERSION"] = 8] = "DEVICE_VERSION";
  ReportReadLength[ReportReadLength["PROFILE"] = 128] = "PROFILE";
  ReportReadLength[ReportReadLength["PROFILE_SETTING"] = 10] = "PROFILE_SETTING";
})(ReportReadLength ||= {});
var MessageTypes;
((MessageTypes) => {
  MessageTypes[MessageTypes["BATTERY"] = 64] = "BATTERY";
  MessageTypes[MessageTypes["BATTERY1"] = 65] = "BATTERY1";
  MessageTypes[MessageTypes["COMMAND_CONFIRMATION"] = 80] = "COMMAND_CONFIRMATION";
  MessageTypes[MessageTypes["VIBRATION_MODE_NOTIFICATION"] = 17] = "VIBRATION_MODE_NOTIFICATION";
  MessageTypes[MessageTypes["DPI_CYCLE"] = 16] = "DPI_CYCLE";
  MessageTypes[MessageTypes["PROFILE_CHANGED"] = 128] = "PROFILE_CHANGED";
})(MessageTypes ||= {});
var MessageTypesLength = 5;
var ConsumerControlEventLength = 3;
var BatteryStatus;
((BatteryStatus) => {
  BatteryStatus[BatteryStatus["NORMAL"] = 1] = "NORMAL";
  BatteryStatus[BatteryStatus["FULLY_CHARGED"] = 2] = "FULLY_CHARGED";
  BatteryStatus[BatteryStatus["CHARGING_IN_PROGRESS"] = 3] = "CHARGING_IN_PROGRESS";
})(BatteryStatus ||= {});
var MAX_PROFILES = 5;
var Profile;
((Profile) => {
  Profile[Profile["Profile1"] = 1] = "Profile1";
  Profile[Profile["Profile2"] = 2] = "Profile2";
  Profile[Profile["Profile3"] = 3] = "Profile3";
  Profile[Profile["Profile4"] = 4] = "Profile4";
  Profile[Profile["Profile5"] = 5] = "Profile5";
})(Profile ||= {});

// stub-events.ts
class EventEmitter {
  _l = new Map;
  on(e, f) {
    (this._l.get(e) ?? this._l.set(e, []).get(e)).push(f);
    return this;
  }
  off(e, f) {
    const a = this._l.get(e);
    if (a)
      this._l.set(e, a.filter((x) => x !== f));
    return this;
  }
  once(e, f) {
    const w = (...a) => {
      this.off(e, w);
      f(...a);
    };
    return this.on(e, w);
  }
  emit(e, ...a) {
    const l = this._l.get(e);
    if (!l || !l.length)
      return false;
    for (const f of [...l])
      f(...a);
    return true;
  }
  removeAllListeners(e) {
    e ? this._l.delete(e) : this._l.clear();
    return this;
  }
  listenerCount(e) {
    return this._l.get(e)?.length ?? 0;
  }
}
var stub_events_default = EventEmitter;

// stub-nodehid.ts
var HIDAsync = {};
var devicesAsync = async () => [];

// ../ref/attack-shark-x11-driver/src/core/transport/HidTransport.ts
class HidTransport {
  options;
  command;
  events;
  consumerControl;
  constructor(options) {
    this.options = options;
  }
  async open() {
    const device = await this.resolveDevice();
    if (!device.command.path)
      throw new TransportError("the path to the command interface was not found");
    if (!device.events.path)
      throw new TransportError("the path to the events interface was not found");
    if (!device.consumerControl.path)
      throw new TransportError("the path to the consumer control interface was not found");
    this.command = await HIDAsync.open(device.command.path);
    this.events = device.command.path === device.events.path ? this.command : await HIDAsync.open(device.events.path);
    this.consumerControl = device.command.path === device.consumerControl.path ? this.command : await HIDAsync.open(device.consumerControl.path);
  }
  async close() {
    await this.command?.close();
    await this.events?.close();
    await this.consumerControl?.close();
    this.command = undefined;
    this.events = undefined;
    this.consumerControl = undefined;
  }
  sendFeatureReport(data) {
    if (!this.command)
      throw new TransportError("Transport is not open");
    return this.command.sendFeatureReport(Buffer.from(data));
  }
  async getFeatureReport(reportId, reportLength) {
    if (!this.command)
      throw new TransportError("Transport is not open");
    const response = await this.command.getFeatureReport(reportId, reportLength);
    return new Uint8Array(response);
  }
  onData(listener) {
    if (!this.events)
      throw new TransportError("Transport is not open");
    this.events.on("data", (data) => {
      listener(Uint8Array.from(data));
    });
    if (!this.consumerControl)
      throw new TransportError("Transport is not open");
    this.consumerControl.on("data", (data) => {
      listener(Uint8Array.from(data));
    });
  }
  onError(listener) {
    this.events?.on("error", listener);
    this.command?.on("error", listener);
    this.consumerControl?.on("error", listener);
  }
  async resolveDevice() {
    const devices = await findX11Devices(this.options);
    const events = devices.find((d) => d.interface === 2 && d.usagePage === 10);
    const command = devices.find((d) => d.interface === 2 && d.usagePage === 11);
    const consumerControl = devices.find((d) => d.interface === 2 && d.usage === 1 && d.usagePage === 12);
    if (!command?.path)
      throw new TransportError("Command HID collection not found");
    if (!events?.path)
      throw new TransportError("Event HID collection not found");
    if (!consumerControl?.path)
      throw new TransportError("Consumer Control HID collection not found");
    return {
      command,
      events,
      consumerControl
    };
  }
}

// ../ref/attack-shark-x11-driver/src/core/transport/index.ts
async function findX11Devices(options) {
  const devices = await devicesAsync();
  return devices.filter((d) => d.vendorId === options.vendorId && (d.productId === options.productIds.wired || d.productId === options.productIds.wireless));
}

// ../ref/attack-shark-x11-driver/src/logger/hex.ts
function hex(value, padStart = 2) {
  return `0x${value.toString(16).padStart(padStart, "0")}`;
}

// ../ref/attack-shark-x11-driver/src/errors.ts
class DriverError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
  }
}

class ParamsError extends DriverError {
  paramName;
  constructor(paramName, message, options) {
    super(message ?? `The parameter ${paramName} is missing or is not of the desired type.`, options);
    this.paramName = paramName;
  }
}

class DeviceError extends DriverError {
}

class InterfaceError extends DriverError {
  interfaceNumber;
  constructor(message, interfaceNumber, options) {
    super(message, options);
    this.interfaceNumber = interfaceNumber;
  }
}

class TransferError extends DriverError {
  endpoint;
  constructor(message, endpoint, options) {
    super(message, options);
    this.endpoint = endpoint;
  }
}

class ControlTransferError extends TransferError {
  constructor(message, options) {
    super(message, undefined, options);
  }
}

class TimeoutError extends DriverError {
}

class TransportError extends DriverError {
}

class SendCommandError extends DriverError {
}

class CommandInProgressError extends DriverError {
  constructor(options) {
    super("another command is already pending", options);
  }
}

class DriverClosedError extends DriverError {
  constructor() {
    super("The driver has been closed.");
    this.name = "DriverClosedError";
  }
}

// ../ref/attack-shark-x11-driver/src/protocols/ProfileSettingsBuilder.ts
class ProfileSettingsBuilder {
  _buffer = new Uint8Array(10 /* PROFILE_SETTING */).fill(0);
  _view = new DataView(this._buffer.buffer, this._buffer.byteOffset, this._buffer.byteLength);
  _currentProfileId = 1;
  _maxProfileCount = 1;
  constructor(options) {
    this._view.setInt8(0, 12 /* PROFILE_SETTING */);
    this._view.setInt8(1, 10 /* PROFILE_SETTING */);
    this.setCurrentProfile(options?.currentProfileId ?? this._currentProfileId);
    this.setMaxProfileCount(options?.maxProfileCount ?? this._maxProfileCount);
  }
  setCurrentProfile(currentProfileId) {
    if (currentProfileId > MAX_PROFILES)
      throw new ParamsError("currentProfileId", `Oops, it looks like the value provided exceeds the maximum limit of ${MAX_PROFILES} secure profiles.`);
    this._currentProfileId = currentProfileId;
    this._view.setInt8(2, currentProfileId);
    this.updateChecksum();
    return this;
  }
  getCurrentProfile() {
    this._currentProfileId = this._view.getUint8(2);
    return this._currentProfileId;
  }
  setMaxProfileCount(maxProfileCount) {
    if (maxProfileCount > MAX_PROFILES)
      throw new ParamsError("maxProfileCount", `Oops, it looks like the value provided exceeds the maximum limit of ${MAX_PROFILES} secure profiles.`);
    this._maxProfileCount = maxProfileCount;
    this._view.setInt8(4, maxProfileCount);
    return this;
  }
  getMaxProfileCount() {
    this._maxProfileCount = this._view.getUint8(4);
    return this._maxProfileCount;
  }
  updateChecksum() {
    this._view.setUint8(3, ~this._currentProfileId & 255);
    this._view.setUint8(5, ~this._maxProfileCount & 255);
    return this;
  }
  build(mode) {
    this.updateChecksum();
    return mode === 64085 /* Wired */ ? this._buffer.subarray(0, 6) : this._buffer;
  }
  toHexString() {
    return this._buffer.toHex();
  }
}

// ../ref/attack-shark-x11-driver/src/utils/encodeUtf8Fixed.ts
var UTF8_ENCODER = new TextEncoder;
function encodeFixedUtf8(text, byteLength, options = {}) {
  assertValidByteLength(byteLength);
  const { normalization = "NFC", paddingByte = 0, preserveGraphemes = true } = options;
  assertValidByte(paddingByte, "paddingByte");
  const normalizedText = normalization === false ? text : text.normalize(normalization);
  const completeEncoding = UTF8_ENCODER.encode(normalizedText);
  const output = new Uint8Array(byteLength);
  if (paddingByte !== 0) {
    output.fill(paddingByte);
  }
  if (completeEncoding.length <= byteLength) {
    output.set(completeEncoding);
    return {
      bytes: output,
      bytesWritten: completeEncoding.length,
      originalByteLength: completeEncoding.length,
      truncated: false
    };
  }
  let offset = 0;
  for (const segment of iterateUnicodeSegments(normalizedText, preserveGraphemes)) {
    const encodedSegment = UTF8_ENCODER.encode(segment);
    if (offset + encodedSegment.length > byteLength) {
      break;
    }
    output.set(encodedSegment, offset);
    offset += encodedSegment.length;
  }
  return {
    bytes: output,
    bytesWritten: offset,
    originalByteLength: completeEncoding.length,
    truncated: true
  };
}
function* iterateUnicodeSegments(text, preserveGraphemes) {
  if (preserveGraphemes && typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: "grapheme"
    });
    for (const entry of segmenter.segment(text)) {
      yield entry.segment;
    }
    return;
  }
  yield* text;
}
function assertValidByteLength(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`byteLength must be a non-negative safe integer; received ${value}.`);
  }
}
function assertValidByte(value, parameterName) {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`${parameterName} must be an integer between 0x00 and 0xFF; received ${value}.`);
  }
}

// ../ref/attack-shark-x11-driver/src/utils/decodeFixedUtf8.ts
var UTF8_DECODER = new TextDecoder("utf-8", {
  fatal: false
});
var STRICT_UTF8_DECODER = new TextDecoder("utf-8", {
  fatal: true
});
function decodeFixedUtf8(bytes, options = {}) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError(`bytes must be a Uint8Array; received ${describeValue(bytes)}.`);
  }
  const { nullTerminated = true, invalidSequenceHandling = "replace", normalization = false } = options;
  const nullIndex = nullTerminated ? bytes.indexOf(0) : -1;
  const hasNullTerminator = nullIndex !== -1;
  const bytesRead = hasNullTerminator ? nullIndex : bytes.length;
  const encodedValue = bytes.subarray(0, bytesRead);
  const decoder = invalidSequenceHandling === "throw" ? STRICT_UTF8_DECODER : UTF8_DECODER;
  const decodedValue = decoder.decode(encodedValue);
  const value = normalization === false ? decodedValue : decodedValue.normalize(normalization);
  return {
    value,
    bytesRead,
    nullTerminated: hasNullTerminator,
    fieldLength: bytes.length
  };
}
function describeValue(value) {
  if (value === null) {
    return "null";
  }
  if (value === undefined) {
    return "undefined";
  }
  if (typeof value === "object") {
    return value.constructor?.name ?? "object";
  }
  return `${typeof value} (${String(value)})`;
}

// ../ref/attack-shark-x11-driver/src/protocols/MacroBuilder.ts
var MacroPages;
((MacroPages) => {
  MacroPages[MacroPages["First"] = 0] = "First";
  MacroPages[MacroPages["Second"] = 1] = "Second";
  MacroPages[MacroPages["Third"] = 2] = "Third";
})(MacroPages ||= {});
var MacroType;
((MacroType) => {
  MacroType[MacroType["FIXED_LOOP"] = 0] = "FIXED_LOOP";
  MacroType[MacroType["UNTIL_KEY_PRESS"] = 1] = "UNTIL_KEY_PRESS";
  MacroType[MacroType["WHILE_PRESSED"] = 2] = "WHILE_PRESSED";
})(MacroType ||= {});

class MacroBuilder {
  _firstPacket = new Uint8Array(64 /* MACRO */);
  _firstPacketView = new DataView(this._firstPacket.buffer);
  _secondPacket = new Uint8Array(64 /* MACRO */);
  _secondPacketView = new DataView(this._secondPacket.buffer);
  _thirdPacket = new Uint8Array(64 /* MACRO */);
  _thirdPacketView = new DataView(this._thirdPacket.buffer);
  _actions = new Uint8Array(100);
  _actionsOffset = 0;
  _id = 1;
  _type = 0 /* FIXED_LOOP */;
  _macroGunRGB = { r: 0, g: 0, b: 0 };
  _loopTimes = 1;
  _name = "macro1";
  _macroCount = 0;
  constructor(options) {
    this._firstPacketView.setUint8(0, 9 /* MACRO */);
    this._firstPacketView.setUint8(1, 64 /* MACRO */);
    this._firstPacketView.setUint8(2, this._id);
    this._firstPacketView.setUint8(3, 0 /* First */);
    this._secondPacketView.setUint8(0, 9 /* MACRO */);
    this._secondPacketView.setUint8(1, 64 /* MACRO */);
    this._secondPacketView.setUint8(2, this._id);
    this._secondPacketView.setUint8(3, 1 /* Second */);
    this._thirdPacketView.setUint8(0, 9 /* MACRO */);
    this._thirdPacketView.setUint8(1, 64 /* MACRO */);
    this._thirdPacketView.setUint8(2, this._id);
    this._thirdPacketView.setUint8(3, 2 /* Third */);
    this.setProfileId(options?.id ?? this._id);
    this.setType(options?.type ?? this._type);
    this.setMacroGunRGB(options?.macroGunRGB ?? this._macroGunRGB);
    this.setLoopTimes(options?.loopTimes ?? this._loopTimes);
    this.setName(options?.name ?? this._name);
    if (options?.actions)
      this.setBulkActions(options.actions);
  }
  setProfileId(id) {
    if (id < 0 || id > 255)
      throw new ParamsError("id", `Invalid macro id; expected 0x00 to 0xff, but received ${id}`);
    this._id = id;
    this._firstPacketView.setUint8(2, this._id);
    this._secondPacketView.setUint8(2, this._id);
    this._thirdPacketView.setUint8(2, this._id);
    return this;
  }
  getProfileId() {
    this._id = this._firstPacketView.getUint8(2);
    return this._id;
  }
  setType(type) {
    this._type = type;
    this._firstPacketView.setUint8(4, type);
    return this;
  }
  getType() {
    this._type = this._firstPacketView.getUint8(4);
    return this._type;
  }
  setMacroGunRGB(color) {
    this._macroGunRGB = color;
    this._firstPacketView.setUint8(5, color.r);
    this._firstPacketView.setUint8(6, color.g);
    this._firstPacketView.setUint8(7, color.b);
    return this;
  }
  getMacroGunRGB() {
    const r = this._firstPacketView.getUint8(5);
    const g = this._firstPacketView.getUint8(6);
    const b = this._firstPacketView.getUint8(7);
    this._macroGunRGB = { r, g, b };
    return this._macroGunRGB;
  }
  setLoopTimes(repeatTimes) {
    this._loopTimes = repeatTimes;
    this._firstPacketView.setUint8(8, repeatTimes);
    return this;
  }
  getLoopTimes() {
    this._loopTimes = this._firstPacketView.getUint8(8);
    return this._loopTimes;
  }
  setName(name) {
    const macroNameBytes = encodeFixedUtf8(name, 20);
    this._name = decodeFixedUtf8(macroNameBytes.bytes).value;
    this._firstPacket.set(macroNameBytes.bytes, 9);
    return this;
  }
  getName() {
    this._name = decodeFixedUtf8(this._firstPacket.subarray(9, 29)).value;
    return this._name;
  }
  getActionCount() {
    this._macroCount = this._firstPacketView.getUint8(29);
    return this._macroCount;
  }
  setBulkActions(actions) {
    for (const action of actions) {
      this.setAction(action);
    }
    return this;
  }
  setAction(action) {
    const actionToBuffer = action.toBuffer();
    if (actionToBuffer.length + this._actionsOffset > this._actions.length) {
      throw new ParamsError("action", "Max actions reached; cannot add more actions to the macro.", {
        cause: action
      });
    }
    this._actions.set(actionToBuffer, this._actionsOffset);
    this._actionsOffset += actionToBuffer.length;
    this._macroCount += action.isExtended ? 2 : 1;
    this._firstPacketView.setUint8(29, this._macroCount);
    return this;
  }
  calculateChecksum() {
    let checksum = 0;
    for (let i = 4;i < this._firstPacket.length; i++) {
      checksum += this._firstPacketView.getUint8(i);
    }
    for (let i = 4;i < this._secondPacket.length; i++) {
      checksum += this._secondPacketView.getUint8(i);
    }
    for (let i = 4;i < 9; i++) {
      checksum += this._thirdPacketView.getUint8(i);
    }
    return checksum;
  }
  build(_mode) {
    this._firstPacket.set(this._actions.subarray(0, 34), 30);
    this._secondPacket.set(this._actions.subarray(34, 94), 4);
    this._thirdPacket.set(this._actions.subarray(94, 100), 4);
    this._thirdPacketView.setInt16(10, this.calculateChecksum());
    return [this._firstPacket, this._secondPacket, this._thirdPacket];
  }
  toHexString() {
    return [this._firstPacket.toHex(), this._secondPacket.toHex(), this._thirdPacket.toHex()];
  }
}

// ../ref/attack-shark-x11-driver/src/core/keyboard-keypad-page.ts
var keyboardKeypadPage = {
  0: { keyCode: 0, hidName: "Reserved (no event indicated)", name: "Reserved", usageType: "Sel" /* Selector */ },
  1: { keyCode: 1, hidName: "Keyboard ErrorRollOver", name: "errorRollOver", usageType: "Sel" /* Selector */ },
  2: { keyCode: 2, hidName: "Keyboard POSTFail", name: "POSTFail", usageType: "Sel" /* Selector */ },
  3: { keyCode: 3, hidName: "Keyboard ErrorUndefined", name: "ErrorUndefined", usageType: "Sel" /* Selector */ },
  4: { keyCode: 4, hidName: "Keyboard a", name: "a", usageType: "Sel" /* Selector */ },
  5: { keyCode: 5, hidName: "Keyboard b", name: "b", usageType: "Sel" /* Selector */ },
  6: { keyCode: 6, hidName: "Keyboard c", name: "c", usageType: "Sel" /* Selector */ },
  7: { keyCode: 7, hidName: "Keyboard d", name: "d", usageType: "Sel" /* Selector */ },
  8: { keyCode: 8, hidName: "Keyboard e", name: "e", usageType: "Sel" /* Selector */ },
  9: { keyCode: 9, hidName: "Keyboard f", name: "f", usageType: "Sel" /* Selector */ },
  10: { keyCode: 10, hidName: "Keyboard g", name: "g", usageType: "Sel" /* Selector */ },
  11: { keyCode: 11, hidName: "Keyboard h", name: "h", usageType: "Sel" /* Selector */ },
  12: { keyCode: 12, hidName: "Keyboard i", name: "i", usageType: "Sel" /* Selector */ },
  13: { keyCode: 13, hidName: "Keyboard j", name: "j", usageType: "Sel" /* Selector */ },
  14: { keyCode: 14, hidName: "Keyboard k", name: "k", usageType: "Sel" /* Selector */ },
  15: { keyCode: 15, hidName: "Keyboard l", name: "l", usageType: "Sel" /* Selector */ },
  16: { keyCode: 16, hidName: "Keyboard m", name: "m", usageType: "Sel" /* Selector */ },
  17: { keyCode: 17, hidName: "Keyboard n", name: "n", usageType: "Sel" /* Selector */ },
  18: { keyCode: 18, hidName: "Keyboard o", name: "o", usageType: "Sel" /* Selector */ },
  19: { keyCode: 19, hidName: "Keyboard p", name: "p", usageType: "Sel" /* Selector */ },
  20: { keyCode: 20, hidName: "Keyboard q", name: "q", usageType: "Sel" /* Selector */ },
  21: { keyCode: 21, hidName: "Keyboard r", name: "r", usageType: "Sel" /* Selector */ },
  22: { keyCode: 22, hidName: "Keyboard s", name: "s", usageType: "Sel" /* Selector */ },
  23: { keyCode: 23, hidName: "Keyboard t", name: "t", usageType: "Sel" /* Selector */ },
  24: { keyCode: 24, hidName: "Keyboard u", name: "u", usageType: "Sel" /* Selector */ },
  25: { keyCode: 25, hidName: "Keyboard v", name: "v", usageType: "Sel" /* Selector */ },
  26: { keyCode: 26, hidName: "Keyboard w", name: "w", usageType: "Sel" /* Selector */ },
  27: { keyCode: 27, hidName: "Keyboard x", name: "x", usageType: "Sel" /* Selector */ },
  28: { keyCode: 28, hidName: "Keyboard y", name: "y", usageType: "Sel" /* Selector */ },
  29: { keyCode: 29, hidName: "Keyboard z", name: "z", usageType: "Sel" /* Selector */ },
  30: { keyCode: 30, hidName: "Keyboard 1", name: "1", usageType: "Sel" /* Selector */ },
  31: { keyCode: 31, hidName: "Keyboard 2", name: "2", usageType: "Sel" /* Selector */ },
  32: { keyCode: 32, hidName: "Keyboard 3", name: "3", usageType: "Sel" /* Selector */ },
  33: { keyCode: 33, hidName: "Keyboard 4", name: "4", usageType: "Sel" /* Selector */ },
  34: { keyCode: 34, hidName: "Keyboard 5", name: "5", usageType: "Sel" /* Selector */ },
  35: { keyCode: 35, hidName: "Keyboard 6", name: "6", usageType: "Sel" /* Selector */ },
  36: { keyCode: 36, hidName: "Keyboard 7", name: "7", usageType: "Sel" /* Selector */ },
  37: { keyCode: 37, hidName: "Keyboard 8", name: "8", usageType: "Sel" /* Selector */ },
  38: { keyCode: 38, hidName: "Keyboard 9", name: "9", usageType: "Sel" /* Selector */ },
  39: { keyCode: 39, hidName: "Keyboard 0", name: "0", usageType: "Sel" /* Selector */ },
  40: { keyCode: 40, hidName: "Keyboard Return", name: "Return", usageType: "Sel" /* Selector */ },
  41: { keyCode: 41, hidName: "Keyboard ESCAPE", name: "ESCAPE", usageType: "Sel" /* Selector */ },
  42: { keyCode: 42, hidName: "Keyboard DELETE", name: "DELETE", usageType: "Sel" /* Selector */ },
  43: { keyCode: 43, hidName: "Keyboard Tab", name: "Tab", usageType: "Sel" /* Selector */ },
  44: { keyCode: 44, hidName: "Keyboard Spacebar", name: "Spacebar", usageType: "Sel" /* Selector */ },
  45: { keyCode: 45, hidName: "Keyboard -", name: "-", usageType: "Sel" /* Selector */ },
  46: { keyCode: 46, hidName: "Keyboard =", name: "=", usageType: "Sel" /* Selector */ },
  47: { keyCode: 47, hidName: "Keyboard [", name: "[", usageType: "Sel" /* Selector */ },
  48: { keyCode: 48, hidName: "Keyboard ]", name: "]", usageType: "Sel" /* Selector */ },
  49: { keyCode: 49, hidName: "Keyboard \\", name: "\\", usageType: "Sel" /* Selector */ },
  50: { keyCode: 50, hidName: "Keyboard Non-US #", name: "Non-US #", usageType: "Sel" /* Selector */ },
  51: { keyCode: 51, hidName: "Keyboard ;", name: ";", usageType: "Sel" /* Selector */ },
  52: { keyCode: 52, hidName: "Keyboard ‘", name: "‘", usageType: "Sel" /* Selector */ },
  53: { keyCode: 53, hidName: "Keyboard Grave Accent", name: "Grave Accent", usageType: "Sel" /* Selector */ },
  54: { keyCode: 54, hidName: "Keyboard ,", name: ",", usageType: "Sel" /* Selector */ },
  55: { keyCode: 55, hidName: "Keyboard .", name: ".", usageType: "Sel" /* Selector */ },
  56: { keyCode: 56, hidName: "Keyboard /", name: "/", usageType: "Sel" /* Selector */ },
  57: { keyCode: 57, hidName: "Keyboard Caps Lock", name: "caps lock", usageType: "Sel" /* Selector */ },
  58: { keyCode: 58, hidName: "Keyboard F1", name: "F1", usageType: "Sel" /* Selector */ },
  59: { keyCode: 59, hidName: "Keyboard F2", name: "F2", usageType: "Sel" /* Selector */ },
  60: { keyCode: 60, hidName: "Keyboard F3", name: "F3", usageType: "Sel" /* Selector */ },
  61: { keyCode: 61, hidName: "Keyboard F4", name: "F4", usageType: "Sel" /* Selector */ },
  62: { keyCode: 62, hidName: "Keyboard F5", name: "F5", usageType: "Sel" /* Selector */ },
  63: { keyCode: 63, hidName: "Keyboard F6", name: "F6", usageType: "Sel" /* Selector */ },
  64: { keyCode: 64, hidName: "Keyboard F7", name: "F7", usageType: "Sel" /* Selector */ },
  65: { keyCode: 65, hidName: "Keyboard F8", name: "F8", usageType: "Sel" /* Selector */ },
  66: { keyCode: 66, hidName: "Keyboard F9", name: "F9", usageType: "Sel" /* Selector */ },
  67: { keyCode: 67, hidName: "Keyboard F10", name: "F10", usageType: "Sel" /* Selector */ },
  68: { keyCode: 68, hidName: "Keyboard F11", name: "F11", usageType: "Sel" /* Selector */ },
  69: { keyCode: 69, hidName: "Keyboard F12", name: "F12", usageType: "Sel" /* Selector */ },
  70: { keyCode: 70, hidName: "Keyboard PrintScreen", name: "PrintScreen", usageType: "Sel" /* Selector */ },
  71: { keyCode: 71, hidName: "Keyboard Scroll Lock", name: "Scroll Lock", usageType: "Sel" /* Selector */ },
  72: { keyCode: 72, hidName: "Keyboard Pause", name: "Pause", usageType: "Sel" /* Selector */ },
  73: { keyCode: 73, hidName: "Keyboard Insert", name: "Insert", usageType: "Sel" /* Selector */ },
  74: { keyCode: 74, hidName: "Keyboard Home", name: "Home", usageType: "Sel" /* Selector */ },
  75: { keyCode: 75, hidName: "Keyboard PageUp", name: "PageUp", usageType: "Sel" /* Selector */ },
  76: { keyCode: 76, hidName: "Keyboard Delete Forward", name: "Delete Forward", usageType: "Sel" /* Selector */ },
  77: { keyCode: 77, hidName: "Keyboard End", name: "End", usageType: "Sel" /* Selector */ },
  78: { keyCode: 78, hidName: "Keyboard PageDown", name: "PageDown", usageType: "Sel" /* Selector */ },
  79: { keyCode: 79, hidName: "Keyboard RightArrow", name: "RightArrow", usageType: "Sel" /* Selector */ },
  80: { keyCode: 80, hidName: "Keyboard LeftArrow", name: "LeftArrow", usageType: "Sel" /* Selector */ },
  81: { keyCode: 81, hidName: "Keyboard DownArrow", name: "DownArrow", usageType: "Sel" /* Selector */ },
  82: { keyCode: 82, hidName: "Keyboard UpArrow", name: "UpArrow", usageType: "Sel" /* Selector */ },
  83: { keyCode: 83, hidName: "Keypad Num Lock", name: "Keypad Num Lock", usageType: "Sel" /* Selector */ },
  84: { keyCode: 84, hidName: "Keypad /", name: "Keypad /", usageType: "Sel" /* Selector */ },
  85: { keyCode: 85, hidName: "Keypad *", name: "Keypad *", usageType: "Sel" /* Selector */ },
  86: { keyCode: 86, hidName: "Keypad -", name: "Keypad -", usageType: "Sel" /* Selector */ },
  87: { keyCode: 87, hidName: "Keypad +", name: "Keypad +", usageType: "Sel" /* Selector */ },
  88: { keyCode: 88, hidName: "Keypad ENTER", name: "Keypad ENTER", usageType: "Sel" /* Selector */ },
  89: { keyCode: 89, hidName: "Keypad 1", name: "Keypad 1", usageType: "Sel" /* Selector */ },
  90: { keyCode: 90, hidName: "Keypad 2", name: "Keypad 2", usageType: "Sel" /* Selector */ },
  91: { keyCode: 91, hidName: "Keypad 3", name: "Keypad 3", usageType: "Sel" /* Selector */ },
  92: { keyCode: 92, hidName: "Keypad 4", name: "Keypad 4", usageType: "Sel" /* Selector */ },
  93: { keyCode: 93, hidName: "Keypad 5", name: "Keypad 5", usageType: "Sel" /* Selector */ },
  94: { keyCode: 94, hidName: "Keypad 6", name: "Keypad 6", usageType: "Sel" /* Selector */ },
  95: { keyCode: 95, hidName: "Keypad 7", name: "Keypad 7", usageType: "Sel" /* Selector */ },
  96: { keyCode: 96, hidName: "Keypad 8", name: "Keypad 8", usageType: "Sel" /* Selector */ },
  97: { keyCode: 97, hidName: "Keypad 9", name: "Keypad 9", usageType: "Sel" /* Selector */ },
  98: { keyCode: 98, hidName: "Keypad 0", name: "Keypad 0", usageType: "Sel" /* Selector */ },
  99: { keyCode: 99, hidName: "Keypad .", name: "Keypad .", usageType: "Sel" /* Selector */ },
  100: { keyCode: 100, hidName: "Keyboard Non \\", name: "Non \\", usageType: "Sel" /* Selector */ },
  101: { keyCode: 101, hidName: "Keyboard Application", name: "Application", usageType: "Sel" /* Selector */ },
  102: { keyCode: 102, hidName: "Keyboard Power", name: "Power", usageType: "Sel" /* Selector */ },
  103: { keyCode: 103, hidName: "Keypad =", name: "Keypad =", usageType: "Sel" /* Selector */ },
  104: { keyCode: 104, hidName: "Keyboard F13", name: "F13", usageType: "Sel" /* Selector */ },
  105: { keyCode: 105, hidName: "Keyboard F14", name: "F14", usageType: "Sel" /* Selector */ },
  106: { keyCode: 106, hidName: "Keyboard F15", name: "F15", usageType: "Sel" /* Selector */ },
  107: { keyCode: 107, hidName: "Keyboard F16", name: "F16", usageType: "Sel" /* Selector */ },
  108: { keyCode: 108, hidName: "Keyboard F17", name: "F17", usageType: "Sel" /* Selector */ },
  109: { keyCode: 109, hidName: "Keyboard F18", name: "F18", usageType: "Sel" /* Selector */ },
  110: { keyCode: 110, hidName: "Keyboard F19", name: "F19", usageType: "Sel" /* Selector */ },
  111: { keyCode: 111, hidName: "Keyboard F20", name: "F20", usageType: "Sel" /* Selector */ },
  112: { keyCode: 112, hidName: "Keyboard F21", name: "F21", usageType: "Sel" /* Selector */ },
  113: { keyCode: 113, hidName: "Keyboard F22", name: "F22", usageType: "Sel" /* Selector */ },
  114: { keyCode: 114, hidName: "Keyboard F23", name: "F23", usageType: "Sel" /* Selector */ },
  115: { keyCode: 115, hidName: "Keyboard F24", name: "F24", usageType: "Sel" /* Selector */ },
  116: { keyCode: 116, hidName: "Keyboard Execute", name: "Execute", usageType: "Sel" /* Selector */ },
  117: { keyCode: 117, hidName: "Keyboard Help", name: "Help", usageType: "Sel" /* Selector */ },
  118: { keyCode: 118, hidName: "Keyboard Menu", name: "Menu", usageType: "Sel" /* Selector */ },
  119: { keyCode: 119, hidName: "Keyboard Select", name: "Select", usageType: "Sel" /* Selector */ },
  120: { keyCode: 120, hidName: "Keyboard Stop", name: "Stop", usageType: "Sel" /* Selector */ },
  121: { keyCode: 121, hidName: "Keyboard Again", name: "Again", usageType: "Sel" /* Selector */ },
  122: { keyCode: 122, hidName: "Keyboard Undo", name: "Undo", usageType: "Sel" /* Selector */ },
  123: { keyCode: 123, hidName: "Keyboard Cut", name: "Cut", usageType: "Sel" /* Selector */ },
  124: { keyCode: 124, hidName: "Keyboard Copy", name: "Copy", usageType: "Sel" /* Selector */ },
  125: { keyCode: 125, hidName: "Keyboard Paste", name: "Paste", usageType: "Sel" /* Selector */ },
  126: { keyCode: 126, hidName: "Keyboard Find", name: "Find", usageType: "Sel" /* Selector */ },
  127: { keyCode: 127, hidName: "Keyboard Mute", name: "Mute", usageType: "Sel" /* Selector */ },
  128: { keyCode: 128, hidName: "Keyboard Volume Up", name: "Volume Up", usageType: "Sel" /* Selector */ },
  129: { keyCode: 129, hidName: "Keyboard Volume Down", name: "Volume Down", usageType: "Sel" /* Selector */ },
  130: {
    keyCode: 130,
    hidName: "Keyboard Locking Caps Lock",
    name: "Locking Caps Lock",
    usageType: "Sel" /* Selector */
  },
  131: {
    keyCode: 131,
    hidName: "Keyboard Locking Num Lock",
    name: "Locking Num Lock",
    usageType: "Sel" /* Selector */
  },
  132: {
    keyCode: 132,
    hidName: "Keyboard Locking Scroll Lock",
    name: "Locking Scroll Lock",
    usageType: "Sel" /* Selector */
  },
  133: { keyCode: 133, hidName: "Keypad Comma13", name: "Keypad Comma13", usageType: "Sel" /* Selector */ },
  134: { keyCode: 134, hidName: "Keypad Equal Sign14", name: "Keypad Equal Sign14", usageType: "Sel" /* Selector */ },
  135: { keyCode: 135, hidName: "Keyboard International1", name: "International1", usageType: "Sel" /* Selector */ },
  136: { keyCode: 136, hidName: "Keyboard International2", name: "International2", usageType: "Sel" /* Selector */ },
  137: { keyCode: 137, hidName: "Keyboard International3", name: "International3", usageType: "Sel" /* Selector */ },
  138: { keyCode: 138, hidName: "Keyboard International4", name: "International4", usageType: "Sel" /* Selector */ },
  139: { keyCode: 139, hidName: "Keyboard International5", name: "International5", usageType: "Sel" /* Selector */ },
  140: { keyCode: 140, hidName: "Keyboard International6", name: "International6", usageType: "Sel" /* Selector */ },
  141: { keyCode: 141, hidName: "Keyboard International7", name: "International7", usageType: "Sel" /* Selector */ },
  142: { keyCode: 142, hidName: "Keyboard International8", name: "International8", usageType: "Sel" /* Selector */ },
  143: { keyCode: 143, hidName: "Keyboard International9", name: "International9", usageType: "Sel" /* Selector */ },
  144: { keyCode: 144, hidName: "Keyboard LANG1", name: "LANG1", usageType: "Sel" /* Selector */ },
  145: { keyCode: 145, hidName: "Keyboard LANG2", name: "LANG2", usageType: "Sel" /* Selector */ },
  146: { keyCode: 146, hidName: "Keyboard LANG3", name: "LANG3", usageType: "Sel" /* Selector */ },
  147: { keyCode: 147, hidName: "Keyboard LANG4", name: "LANG4", usageType: "Sel" /* Selector */ },
  148: { keyCode: 148, hidName: "Keyboard LANG5", name: "LANG5", usageType: "Sel" /* Selector */ },
  149: { keyCode: 149, hidName: "Keyboard LANG6", name: "LANG6", usageType: "Sel" /* Selector */ },
  150: { keyCode: 150, hidName: "Keyboard LANG7", name: "LANG7", usageType: "Sel" /* Selector */ },
  151: { keyCode: 151, hidName: "Keyboard LANG8", name: "LANG8", usageType: "Sel" /* Selector */ },
  152: { keyCode: 152, hidName: "Keyboard LANG9", name: "LANG9", usageType: "Sel" /* Selector */ },
  153: {
    keyCode: 153,
    hidName: "Keyboard Alternate Erase",
    name: "Alternate Erase",
    usageType: "Sel" /* Selector */
  },
  154: {
    keyCode: 154,
    hidName: "Keyboard SysReq/Attention",
    name: "SysReq/Attention",
    usageType: "Sel" /* Selector */
  },
  155: { keyCode: 155, hidName: "Keyboard Cancel", name: "Cancel", usageType: "Sel" /* Selector */ },
  156: { keyCode: 156, hidName: "Keyboard Clear", name: "Clear", usageType: "Sel" /* Selector */ },
  157: { keyCode: 157, hidName: "Keyboard Prior", name: "Prior", usageType: "Sel" /* Selector */ },
  158: { keyCode: 158, hidName: "Keyboard Return", name: "Return", usageType: "Sel" /* Selector */ },
  159: { keyCode: 159, hidName: "Keyboard Separator", name: "Separator", usageType: "Sel" /* Selector */ },
  160: { keyCode: 160, hidName: "Keyboard Out", name: "Out", usageType: "Sel" /* Selector */ },
  161: { keyCode: 161, hidName: "Keyboard Oper", name: "Oper", usageType: "Sel" /* Selector */ },
  162: { keyCode: 162, hidName: "Keyboard Clear/Again", name: "Clear/Again", usageType: "Sel" /* Selector */ },
  163: { keyCode: 163, hidName: "Keyboard CrSel/Props", name: "CrSel/Props", usageType: "Sel" /* Selector */ },
  164: { keyCode: 164, hidName: "Keyboard ExSel", name: "ExSel", usageType: "Sel" /* Selector */ },
  165: { keyCode: 165, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  166: { keyCode: 166, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  167: { keyCode: 167, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  168: { keyCode: 168, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  169: { keyCode: 169, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  170: { keyCode: 170, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  171: { keyCode: 171, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  172: { keyCode: 172, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  174: { keyCode: 174, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  175: { keyCode: 175, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  176: { keyCode: 176, hidName: "Keypad 00", name: "Keypad 00", usageType: "Sel" /* Selector */ },
  177: { keyCode: 177, hidName: "Keypad 000", name: "Keypad 000", usageType: "Sel" /* Selector */ },
  178: { keyCode: 178, hidName: "Thousands Separator", name: "Thousands Separator", usageType: "Sel" /* Selector */ },
  179: { keyCode: 179, hidName: "Decimal Separator", name: "Decimal Separator", usageType: "Sel" /* Selector */ },
  180: { keyCode: 180, hidName: "Currency Unit", name: "Currency Unit", usageType: "Sel" /* Selector */ },
  181: { keyCode: 181, hidName: "Currency Sub", name: "Currency Sub", usageType: "Sel" /* Selector */ },
  182: { keyCode: 182, hidName: "Keypad (", name: "Keypad (", usageType: "Sel" /* Selector */ },
  183: { keyCode: 183, hidName: "Keypad )", name: "Keypad )", usageType: "Sel" /* Selector */ },
  184: { keyCode: 184, hidName: "Keypad {", name: "Keypad {", usageType: "Sel" /* Selector */ },
  185: { keyCode: 185, hidName: "Keypad }", name: "Keypad }", usageType: "Sel" /* Selector */ },
  186: { keyCode: 186, hidName: "Keypad Tab", name: "Keypad Tab", usageType: "Sel" /* Selector */ },
  187: { keyCode: 187, hidName: "Keypad Backspace", name: "Keypad Backspace", usageType: "Sel" /* Selector */ },
  188: { keyCode: 188, hidName: "Keypad A", name: "Keypad A", usageType: "Sel" /* Selector */ },
  189: { keyCode: 189, hidName: "Keypad B", name: "Keypad B", usageType: "Sel" /* Selector */ },
  190: { keyCode: 190, hidName: "Keypad C", name: "Keypad C", usageType: "Sel" /* Selector */ },
  191: { keyCode: 191, hidName: "Keypad D", name: "Keypad D", usageType: "Sel" /* Selector */ },
  192: { keyCode: 192, hidName: "Keypad E", name: "Keypad E", usageType: "Sel" /* Selector */ },
  193: { keyCode: 193, hidName: "Keypad F", name: "Keypad F", usageType: "Sel" /* Selector */ },
  194: { keyCode: 194, hidName: "Keypad XOR", name: "Keypad XOR", usageType: "Sel" /* Selector */ },
  195: { keyCode: 195, hidName: "Keypad ∧", name: "Keypad ∧", usageType: "Sel" /* Selector */ },
  196: { keyCode: 196, hidName: "Keypad %", name: "Keypad %", usageType: "Sel" /* Selector */ },
  197: { keyCode: 197, hidName: "Keypad <", name: "Keypad <", usageType: "Sel" /* Selector */ },
  198: { keyCode: 198, hidName: "Keypad >", name: "Keypad >", usageType: "Sel" /* Selector */ },
  199: { keyCode: 199, hidName: "Keypad &", name: "Keypad &", usageType: "Sel" /* Selector */ },
  200: { keyCode: 200, hidName: "Keypad &&", name: "Keypad &&", usageType: "Sel" /* Selector */ },
  201: { keyCode: 201, hidName: "Keypad |", name: "Keypad |", usageType: "Sel" /* Selector */ },
  202: { keyCode: 202, hidName: "Keypad ||", name: "Keypad ||", usageType: "Sel" /* Selector */ },
  203: { keyCode: 203, hidName: "Keypad :", name: "Keypad :", usageType: "Sel" /* Selector */ },
  204: { keyCode: 204, hidName: "Keypad #", name: "Keypad #", usageType: "Sel" /* Selector */ },
  205: { keyCode: 205, hidName: "Keypad Space", name: "Keypad Space", usageType: "Sel" /* Selector */ },
  206: { keyCode: 206, hidName: "Keypad @", name: "Keypad @", usageType: "Sel" /* Selector */ },
  207: { keyCode: 207, hidName: "Keypad !", name: "Keypad !", usageType: "Sel" /* Selector */ },
  208: { keyCode: 208, hidName: "Keypad Memory Store", name: "Keypad Memory Store", usageType: "Sel" /* Selector */ },
  209: {
    keyCode: 209,
    hidName: "Keypad Memory Recall",
    name: "Keypad Memory Recall",
    usageType: "Sel" /* Selector */
  },
  210: { keyCode: 210, hidName: "Keypad Memory Clear", name: "Keypad Memory Clear", usageType: "Sel" /* Selector */ },
  211: { keyCode: 211, hidName: "Keypad Memory Add", name: "Keypad Memory Add", usageType: "Sel" /* Selector */ },
  212: {
    keyCode: 212,
    hidName: "Keypad Memory Subtract",
    name: "Keypad Memory Subtract",
    usageType: "Sel" /* Selector */
  },
  213: {
    keyCode: 213,
    hidName: "Keypad Memory Multiply",
    name: "Keypad Memory Multiply",
    usageType: "Sel" /* Selector */
  },
  214: {
    keyCode: 214,
    hidName: "Keypad Memory Divide",
    name: "Keypad Memory Divide",
    usageType: "Sel" /* Selector */
  },
  215: { keyCode: 215, hidName: "Keypad +/-", name: "Keypad +/-", usageType: "Sel" /* Selector */ },
  216: { keyCode: 216, hidName: "Keypad Clear", name: "Keypad Clear", usageType: "Sel" /* Selector */ },
  217: { keyCode: 217, hidName: "Keypad Clear", name: "Keypad Clear", usageType: "Sel" /* Selector */ },
  218: { keyCode: 218, hidName: "Keypad Binary", name: "Keypad Binary", usageType: "Sel" /* Selector */ },
  219: { keyCode: 219, hidName: "Keypad Octal", name: "Keypad Octal", usageType: "Sel" /* Selector */ },
  220: { keyCode: 220, hidName: "Keypad Decimal", name: "Keypad Decimal", usageType: "Sel" /* Selector */ },
  222: { keyCode: 222, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  223: { keyCode: 223, hidName: "Reserved", name: "Reserved", usageType: "" /* Reserved */ },
  221: { keyCode: 221, hidName: "Keypad Hexadecimal", name: "Keypad Hexadecimal", usageType: "Sel" /* Selector */ },
  224: { keyCode: 224, hidName: "Keyboard LeftControl", name: "LeftControl", usageType: "DV" /* DynamicValue */ },
  225: { keyCode: 225, hidName: "Keyboard LeftShift", name: "LeftShift", usageType: "DV" /* DynamicValue */ },
  226: { keyCode: 226, hidName: "Keyboard LeftAlt", name: "LeftAlt", usageType: "DV" /* DynamicValue */ },
  227: { keyCode: 227, hidName: "Keyboard Left", name: "Left", usageType: "DV" /* DynamicValue */ },
  228: { keyCode: 228, hidName: "Keyboard RightControl", name: "RightControl", usageType: "DV" /* DynamicValue */ },
  229: { keyCode: 229, hidName: "Keyboard RightShift", name: "RightShift", usageType: "DV" /* DynamicValue */ },
  230: { keyCode: 230, hidName: "Keyboard RightAlt", name: "RightAlt", usageType: "DV" /* DynamicValue */ },
  231: { keyCode: 231, hidName: "Keyboard Right GUI", name: "Right GUI", usageType: "DV" /* DynamicValue */ }
};
var FirmwareAction;
((FirmwareAction) => {
  FirmwareAction[FirmwareAction["DISABLE_BUTTON"] = 1] = "DISABLE_BUTTON";
  FirmwareAction[FirmwareAction["LEFT_CLICK"] = 2] = "LEFT_CLICK";
  FirmwareAction[FirmwareAction["RIGHT_CLICK"] = 3] = "RIGHT_CLICK";
  FirmwareAction[FirmwareAction["MIDDLE_CLICK"] = 4] = "MIDDLE_CLICK";
  FirmwareAction[FirmwareAction["BACKWARD"] = 5] = "BACKWARD";
  FirmwareAction[FirmwareAction["FORWARD"] = 6] = "FORWARD";
  FirmwareAction[FirmwareAction["FIRE"] = 8] = "FIRE";
  FirmwareAction[FirmwareAction["DOUBLE_CLICK"] = 7] = "DOUBLE_CLICK";
  FirmwareAction[FirmwareAction["SCROLL_UP"] = 9] = "SCROLL_UP";
  FirmwareAction[FirmwareAction["SCROLL_DOWN"] = 10] = "SCROLL_DOWN";
  FirmwareAction[FirmwareAction["DPI_CYCLE"] = 13] = "DPI_CYCLE";
  FirmwareAction[FirmwareAction["DPI_PLUS"] = 14] = "DPI_PLUS";
  FirmwareAction[FirmwareAction["DPI_MINUS"] = 15] = "DPI_MINUS";
  FirmwareAction[FirmwareAction["KEYBOARD"] = 17] = "KEYBOARD";
  FirmwareAction[FirmwareAction["CUSTOM_MACRO"] = 18] = "CUSTOM_MACRO";
  FirmwareAction[FirmwareAction["LEFT_CLICK_MACRO"] = 50] = "LEFT_CLICK_MACRO";
  FirmwareAction[FirmwareAction["EXIT_LEFT_CLICK_MACRO"] = 51] = "EXIT_LEFT_CLICK_MACRO";
  FirmwareAction[FirmwareAction["POLLING_RATE_CYCLE"] = 40] = "POLLING_RATE_CYCLE";
  FirmwareAction[FirmwareAction["PROFILE_CYCLE"] = 52] = "PROFILE_CYCLE";
  FirmwareAction[FirmwareAction["PROFILE_UP"] = 53] = "PROFILE_UP";
  FirmwareAction[FirmwareAction["PROFILE_DOWN"] = 54] = "PROFILE_DOWN";
  FirmwareAction[FirmwareAction["MEDIA_PLAYER"] = 21] = "MEDIA_PLAYER";
  FirmwareAction[FirmwareAction["PREVIOUS_TRACK"] = 22] = "PREVIOUS_TRACK";
  FirmwareAction[FirmwareAction["NEXT_TRACK"] = 23] = "NEXT_TRACK";
  FirmwareAction[FirmwareAction["PLAY_PAUSE"] = 24] = "PLAY_PAUSE";
  FirmwareAction[FirmwareAction["STOP"] = 25] = "STOP";
  FirmwareAction[FirmwareAction["MUTE_UNMUTE"] = 26] = "MUTE_UNMUTE";
  FirmwareAction[FirmwareAction["VOL_PLUS"] = 27] = "VOL_PLUS";
  FirmwareAction[FirmwareAction["VOL_MINUS"] = 28] = "VOL_MINUS";
  FirmwareAction[FirmwareAction["BROWSER_HOME"] = 37] = "BROWSER_HOME";
  FirmwareAction[FirmwareAction["BROWSER_REFRESH"] = 36] = "BROWSER_REFRESH";
  FirmwareAction[FirmwareAction["BROWSER_SEARCH"] = 38] = "BROWSER_SEARCH";
  FirmwareAction[FirmwareAction["BROWSER_FAVORITES"] = 31] = "BROWSER_FAVORITES";
  FirmwareAction[FirmwareAction["BROWSER_FORWARD"] = 32] = "BROWSER_FORWARD";
  FirmwareAction[FirmwareAction["BROWSER_BACKWARD"] = 33] = "BROWSER_BACKWARD";
  FirmwareAction[FirmwareAction["BROWSER_STOP"] = 34] = "BROWSER_STOP";
  FirmwareAction[FirmwareAction["CALCULATOR"] = 29] = "CALCULATOR";
  FirmwareAction[FirmwareAction["EMAIL"] = 30] = "EMAIL";
  FirmwareAction[FirmwareAction["MY_COMPUTER"] = 35] = "MY_COMPUTER";
  FirmwareAction[FirmwareAction["LIGHTING_MODE_CYCLE"] = 41] = "LIGHTING_MODE_CYCLE";
  FirmwareAction[FirmwareAction["SNIPER_DPI"] = 16] = "SNIPER_DPI";
  FirmwareAction[FirmwareAction["OPEN_START_MENU"] = 20] = "OPEN_START_MENU";
  FirmwareAction[FirmwareAction["MODE_KEY"] = 60] = "MODE_KEY";
  FirmwareAction[FirmwareAction["LAUNCH_PROGRAM"] = 19] = "LAUNCH_PROGRAM";
  FirmwareAction[FirmwareAction["LED_TOGGLE"] = 48] = "LED_TOGGLE";
})(FirmwareAction ||= {});
var ConsumerUsage;
((ConsumerUsage) => {
  ConsumerUsage[ConsumerUsage["RELEASE_BUTTON"] = 0] = "RELEASE_BUTTON";
  ConsumerUsage[ConsumerUsage["MEDIA_PLAYER"] = 387] = "MEDIA_PLAYER";
  ConsumerUsage[ConsumerUsage["PREVIOUS_TRACK"] = 182] = "PREVIOUS_TRACK";
  ConsumerUsage[ConsumerUsage["NEXT_TRACK"] = 181] = "NEXT_TRACK";
  ConsumerUsage[ConsumerUsage["PLAY_PAUSE"] = 205] = "PLAY_PAUSE";
  ConsumerUsage[ConsumerUsage["STOP"] = 183] = "STOP";
  ConsumerUsage[ConsumerUsage["MUTE_UNMUTE"] = 226] = "MUTE_UNMUTE";
  ConsumerUsage[ConsumerUsage["VOL_PLUS"] = 233] = "VOL_PLUS";
  ConsumerUsage[ConsumerUsage["VOL_MINUS"] = 234] = "VOL_MINUS";
  ConsumerUsage[ConsumerUsage["EMAIL"] = 394] = "EMAIL";
  ConsumerUsage[ConsumerUsage["CALCULATOR"] = 402] = "CALCULATOR";
  ConsumerUsage[ConsumerUsage["MY_COMPUTER"] = 404] = "MY_COMPUTER";
  ConsumerUsage[ConsumerUsage["BROWSER_HOME"] = 547] = "BROWSER_HOME";
  ConsumerUsage[ConsumerUsage["BROWSER_REFRESH"] = 551] = "BROWSER_REFRESH";
  ConsumerUsage[ConsumerUsage["BROWSER_FAVORITES"] = 554] = "BROWSER_FAVORITES";
  ConsumerUsage[ConsumerUsage["BROWSER_BACKWARD"] = 548] = "BROWSER_BACKWARD";
  ConsumerUsage[ConsumerUsage["BROWSER_FORWARD"] = 549] = "BROWSER_FORWARD";
  ConsumerUsage[ConsumerUsage["BROWSER_STOP"] = 550] = "BROWSER_STOP";
  ConsumerUsage[ConsumerUsage["BROWSER_SEARCH"] = 545] = "BROWSER_SEARCH";
})(ConsumerUsage ||= {});
var Modifiers;
((Modifiers) => {
  Modifiers[Modifiers["None"] = 0] = "None";
  Modifiers[Modifiers["CTRL"] = 1] = "CTRL";
  Modifiers[Modifiers["SHIFT"] = 2] = "SHIFT";
  Modifiers[Modifiers["ALT"] = 4] = "ALT";
  Modifiers[Modifiers["WIN"] = 8] = "WIN";
})(Modifiers ||= {});
var KeyCode;
((KeyCode) => {
  KeyCode[KeyCode["None"] = 0] = "None";
  KeyCode[KeyCode["ONLY_USED_BY_EASY_AIM"] = 3] = "ONLY_USED_BY_EASY_AIM";
  KeyCode[KeyCode["A"] = 4] = "A";
  KeyCode[KeyCode["B"] = 5] = "B";
  KeyCode[KeyCode["C"] = 6] = "C";
  KeyCode[KeyCode["D"] = 7] = "D";
  KeyCode[KeyCode["E"] = 8] = "E";
  KeyCode[KeyCode["F"] = 9] = "F";
  KeyCode[KeyCode["G"] = 10] = "G";
  KeyCode[KeyCode["H"] = 11] = "H";
  KeyCode[KeyCode["I"] = 12] = "I";
  KeyCode[KeyCode["J"] = 13] = "J";
  KeyCode[KeyCode["K"] = 14] = "K";
  KeyCode[KeyCode["L"] = 15] = "L";
  KeyCode[KeyCode["M"] = 16] = "M";
  KeyCode[KeyCode["N"] = 17] = "N";
  KeyCode[KeyCode["O"] = 18] = "O";
  KeyCode[KeyCode["P"] = 19] = "P";
  KeyCode[KeyCode["Q"] = 20] = "Q";
  KeyCode[KeyCode["R"] = 21] = "R";
  KeyCode[KeyCode["S"] = 22] = "S";
  KeyCode[KeyCode["T"] = 23] = "T";
  KeyCode[KeyCode["U"] = 24] = "U";
  KeyCode[KeyCode["V"] = 25] = "V";
  KeyCode[KeyCode["W"] = 26] = "W";
  KeyCode[KeyCode["X"] = 27] = "X";
  KeyCode[KeyCode["Y"] = 28] = "Y";
  KeyCode[KeyCode["Z"] = 29] = "Z";
  KeyCode[KeyCode["DIGIT_1"] = 30] = "DIGIT_1";
  KeyCode[KeyCode["DIGIT_2"] = 31] = "DIGIT_2";
  KeyCode[KeyCode["DIGIT_3"] = 32] = "DIGIT_3";
  KeyCode[KeyCode["DIGIT_4"] = 33] = "DIGIT_4";
  KeyCode[KeyCode["DIGIT_5"] = 34] = "DIGIT_5";
  KeyCode[KeyCode["DIGIT_6"] = 35] = "DIGIT_6";
  KeyCode[KeyCode["DIGIT_7"] = 36] = "DIGIT_7";
  KeyCode[KeyCode["DIGIT_8"] = 37] = "DIGIT_8";
  KeyCode[KeyCode["DIGIT_9"] = 38] = "DIGIT_9";
  KeyCode[KeyCode["DIGIT_0"] = 39] = "DIGIT_0";
  KeyCode[KeyCode["ENTER"] = 40] = "ENTER";
  KeyCode[KeyCode["ESC"] = 41] = "ESC";
  KeyCode[KeyCode["BACKSPACE"] = 42] = "BACKSPACE";
  KeyCode[KeyCode["TAB"] = 43] = "TAB";
  KeyCode[KeyCode["LShift"] = 225] = "LShift";
  KeyCode[KeyCode["RShift"] = 229] = "RShift";
  KeyCode[KeyCode["LAlt"] = 226] = "LAlt";
  KeyCode[KeyCode["RAlt"] = 230] = "RAlt";
  KeyCode[KeyCode["LCrtl"] = 224] = "LCrtl";
  KeyCode[KeyCode["RCrtl"] = 228] = "RCrtl";
  KeyCode[KeyCode["LWin"] = 227] = "LWin";
  KeyCode[KeyCode["RWin"] = 231] = "RWin";
  KeyCode[KeyCode["SPACE"] = 44] = "SPACE";
  KeyCode[KeyCode["BRACKET_RIGHT"] = 48] = "BRACKET_RIGHT";
  KeyCode[KeyCode["BACKSLASH"] = 49] = "BACKSLASH";
  KeyCode[KeyCode["NON_US_HASH"] = 50] = "NON_US_HASH";
  KeyCode[KeyCode["SEMICOLON"] = 51] = "SEMICOLON";
  KeyCode[KeyCode["QUOTE"] = 52] = "QUOTE";
  KeyCode[KeyCode["BACKQUOTE"] = 53] = "BACKQUOTE";
  KeyCode[KeyCode["COMMA"] = 54] = "COMMA";
  KeyCode[KeyCode["PERIOD"] = 55] = "PERIOD";
  KeyCode[KeyCode["SLASH"] = 56] = "SLASH";
  KeyCode[KeyCode["CAPS_LOCK"] = 57] = "CAPS_LOCK";
  KeyCode[KeyCode["F1"] = 58] = "F1";
  KeyCode[KeyCode["F2"] = 59] = "F2";
  KeyCode[KeyCode["F3"] = 60] = "F3";
  KeyCode[KeyCode["F4"] = 61] = "F4";
  KeyCode[KeyCode["F5"] = 62] = "F5";
  KeyCode[KeyCode["F6"] = 63] = "F6";
  KeyCode[KeyCode["F7"] = 64] = "F7";
  KeyCode[KeyCode["F8"] = 65] = "F8";
  KeyCode[KeyCode["F9"] = 66] = "F9";
  KeyCode[KeyCode["F10"] = 67] = "F10";
  KeyCode[KeyCode["F11"] = 68] = "F11";
  KeyCode[KeyCode["F12"] = 69] = "F12";
  KeyCode[KeyCode["PRINT_SCREEN"] = 70] = "PRINT_SCREEN";
  KeyCode[KeyCode["SCROLL_LOCK"] = 71] = "SCROLL_LOCK";
  KeyCode[KeyCode["PAUSE"] = 72] = "PAUSE";
  KeyCode[KeyCode["INSERT"] = 73] = "INSERT";
  KeyCode[KeyCode["HOME"] = 74] = "HOME";
  KeyCode[KeyCode["PAGE_UP"] = 75] = "PAGE_UP";
  KeyCode[KeyCode["DELETE"] = 76] = "DELETE";
  KeyCode[KeyCode["END"] = 77] = "END";
  KeyCode[KeyCode["PAGE_DOWN"] = 78] = "PAGE_DOWN";
  KeyCode[KeyCode["ARROW_RIGHT"] = 79] = "ARROW_RIGHT";
  KeyCode[KeyCode["ARROW_LEFT"] = 80] = "ARROW_LEFT";
  KeyCode[KeyCode["ARROW_DOWN"] = 81] = "ARROW_DOWN";
  KeyCode[KeyCode["ARROW_UP"] = 82] = "ARROW_UP";
  KeyCode[KeyCode["NUM_LOCK"] = 83] = "NUM_LOCK";
  KeyCode[KeyCode["NUMPAD_DIVIDE"] = 84] = "NUMPAD_DIVIDE";
  KeyCode[KeyCode["NUMPAD_MULTIPLY"] = 85] = "NUMPAD_MULTIPLY";
  KeyCode[KeyCode["NUMPAD_SUBTRACT"] = 86] = "NUMPAD_SUBTRACT";
  KeyCode[KeyCode["NUMPAD_ADD"] = 87] = "NUMPAD_ADD";
  KeyCode[KeyCode["NUMPAD_ENTER"] = 88] = "NUMPAD_ENTER";
  KeyCode[KeyCode["NUMPAD_1"] = 89] = "NUMPAD_1";
  KeyCode[KeyCode["NUMPAD_2"] = 90] = "NUMPAD_2";
  KeyCode[KeyCode["NUMPAD_3"] = 91] = "NUMPAD_3";
  KeyCode[KeyCode["NUMPAD_4"] = 92] = "NUMPAD_4";
  KeyCode[KeyCode["NUMPAD_5"] = 93] = "NUMPAD_5";
  KeyCode[KeyCode["NUMPAD_6"] = 94] = "NUMPAD_6";
  KeyCode[KeyCode["NUMPAD_7"] = 95] = "NUMPAD_7";
  KeyCode[KeyCode["NUMPAD_8"] = 96] = "NUMPAD_8";
  KeyCode[KeyCode["NUMPAD_9"] = 97] = "NUMPAD_9";
  KeyCode[KeyCode["NUMPAD_0"] = 98] = "NUMPAD_0";
  KeyCode[KeyCode["NUMPAD_DECIMAL"] = 99] = "NUMPAD_DECIMAL";
  KeyCode[KeyCode["INTL_BACKSLASH"] = 100] = "INTL_BACKSLASH";
  KeyCode[KeyCode["CONTEXT_MENU"] = 101] = "CONTEXT_MENU";
  KeyCode[KeyCode["POWER"] = 102] = "POWER";
  KeyCode[KeyCode["NUMPAD_EQUAL"] = 103] = "NUMPAD_EQUAL";
  KeyCode[KeyCode["F13"] = 104] = "F13";
  KeyCode[KeyCode["F14"] = 105] = "F14";
  KeyCode[KeyCode["F15"] = 106] = "F15";
  KeyCode[KeyCode["F16"] = 107] = "F16";
  KeyCode[KeyCode["F17"] = 108] = "F17";
  KeyCode[KeyCode["F18"] = 109] = "F18";
  KeyCode[KeyCode["F19"] = 110] = "F19";
  KeyCode[KeyCode["F20"] = 111] = "F20";
  KeyCode[KeyCode["F21"] = 112] = "F21";
  KeyCode[KeyCode["F22"] = 113] = "F22";
  KeyCode[KeyCode["F23"] = 114] = "F23";
  KeyCode[KeyCode["F24"] = 115] = "F24";
})(KeyCode ||= {});

// ../ref/attack-shark-x11-driver/src/core/AttackSharkX11.ts
var WRITABLE_REPORTS = new Set([
  4 /* DPI */,
  5 /* LIGHTING_SETTINGS */,
  6 /* POLLING_RATE */,
  7 /* WAKE_UP_MODE */,
  8 /* BUTTON_MAPPING */,
  9 /* MACRO */,
  10 /* PROFILE */,
  11 /* DEVICE_VERSION */,
  12 /* PROFILE_SETTING */,
  160 /* PERMISSION_COMMAND */
]);

class AttackSharkX11 extends stub_events_default {
  logger;
  productId;
  transport;
  battery_status = 3 /* CHARGING_IN_PROGRESS */;
  battery_percentage = -1;
  pendingCommand = null;
  hasReadPermission = false;
  constructor(options) {
    super();
    this.logger = options?.logger ?? null;
    this.transport = options?.transport ?? undefined;
  }
  get connectionMode() {
    return this.productId;
  }
  get connectionModeInHex() {
    return this.productId !== undefined ? `0x${this.productId.toString(16)}` : "undefined";
  }
  async open() {
    try {
      if (!this.transport)
        this.transport = new HidTransport({
          vendorId: VID,
          productIds: {
            wired: 64085 /* Wired */,
            wireless: 64096 /* Wireless */
          }
        });
      await this.transport.open();
      this.transport.onData(this.handleData);
      this.transport.onError(this.handleError);
    } catch (err) {
      const errorMessage = typeof err === "string" ? err : err instanceof Error ? err.message : String(err);
      throw new DriverError(`Oops, a problem occurred while trying to open the device: ${errorMessage}`);
    }
  }
  handleData = (data) => {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    switch (view.byteLength) {
      case MessageTypesLength: {
        const msgType = view.getUint8(2);
        const params1 = view.getUint8(3);
        const params2 = view.getUint8(4);
        this.logger?.info(`received a new message: ${data.toHex()}`, "AttackSharkX11-handleData");
        switch (msgType) {
          case 64 /* BATTERY */:
          case 65 /* BATTERY1 */: {
            try {
              const response = handleBatteryMessage(params1, params2);
              if (response) {
                this.battery_status = response.status;
                this.battery_percentage = response.percentage;
                this.emit("batteryChange", this.battery_status, this.battery_percentage);
              }
            } catch (err) {
              this.logger?.error(`Error handling battery message: ${err}`, "AttackSharkX11-handleData");
            }
            break;
          }
          case 80 /* COMMAND_CONFIRMATION */: {
            try {
              if (!this.pendingCommand)
                return;
              const response = handleCommandConfirmation(params1, params2);
              if (!response)
                return;
              if (this.pendingCommand.reportId !== response.reportId) {
                this.logger?.debug(`ignored a confirmation for report ${hex(response.reportId)} while waiting for ${hex(this.pendingCommand.reportId)}`, "AttackSharkX11-handleData");
                return;
              }
              this.pendingCommand.resolve(response.status);
              clearTimeout(this.pendingCommand.timeout);
              this.pendingCommand = null;
            } catch (err) {
              this.logger?.error(`Error handling command confirmation: ${err}`, "AttackSharkX11-handleData");
            }
            break;
          }
          case 128 /* PROFILE_CHANGED */: {
            const TAG = "AttackSharkX11-handleData-messages";
            try {
              const response = handleProfileChanged(params1, params2);
              this.emit("profileChanged", response);
            } catch (err) {
              this.logger?.error(`Error handling profile changed command: ${err}`, TAG);
            }
            break;
          }
          default: {
            this.logger?.debug(`In the messaging event, an event was ignored because it lacked proper handling;` + ` event code: ${hex(msgType)}, params1: ${hex(view.getUint8(3))}, params2: ${hex(view.getUint8(4))}`, "AttackSharkX11-handleData");
          }
        }
        break;
      }
      case ConsumerControlEventLength: {
        const usage = view.getUint16(1, true);
        const name = ConsumerUsage[usage] ?? "Unknown";
        this.logger?.info(`received a consumer control: ${name} (${hex(usage, 4)})`);
        this.emit("consumerUsage", usage);
        break;
      }
      default: {
        this.logger?.debug(`In the messaging event, an event was ignored because it lacked proper handling; raw: ${data.toHex()}`, "AttackSharkX11-handleData");
      }
    }
  };
  handleError = (error) => {
    const errorMessage = typeof error === "string" ? error : error instanceof Error ? error.message : String(error);
    if (errorMessage.includes("could not read")) {
      this.logger?.debug("Suppressed HID read error:", errorMessage);
      return;
    }
    const errorObj = error instanceof Error ? error : new Error(errorMessage);
    if (this.listenerCount("error") > 0) {
      this.emit("error", errorObj);
    } else {
      this.logger?.error("Unhandled HID error:", errorObj);
    }
  };
  async close() {
    if (!this.transport)
      return;
    this.rejectPendingCommand(new DriverClosedError);
    this.removeAllListeners();
    this.hasReadPermission = false;
    try {
      await this.transport.close();
      this.transport = undefined;
    } catch (e) {
      this.logger?.error(`an error occurred while attempting to close the transport: ${e}`);
      throw new DriverError("an error occurred while attempting to close the transport", { cause: e });
    }
  }
  rejectPendingCommand(error) {
    const pending = this.pendingCommand;
    if (!pending)
      return;
    clearTimeout(pending.timeout);
    pending.reject(error instanceof Error ? error : new Error(String(error)));
    this.pendingCommand = null;
  }
  async sendCommand(reportId, buffer, timeoutMs = 1000) {
    if (this.transport === undefined)
      throw new DriverError("You have to open the device first");
    if (this.pendingCommand)
      throw new CommandInProgressError({ cause: this.pendingCommand });
    const promise = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingCommand = null;
        reject(new TimeoutError(`timeout waiting for ACK of report ${hex(reportId)}`));
      }, timeoutMs);
      this.pendingCommand = {
        reportId,
        resolve,
        reject,
        timeout
      };
    });
    promise.catch(() => {
      return;
    });
    try {
      await this.sendFeatureReport(buffer);
    } catch (error) {
      this.rejectPendingCommand(error);
      throw error;
    }
    return promise;
  }
  async sendFeatureReport(buffer) {
    if (this.transport === undefined)
      throw new DriverError("You have to open the device first");
    if (!WRITABLE_REPORTS.has(buffer[0] ?? -1))
      throw new DriverError(`refusing to write report ${hex(buffer[0] ?? 0)}, it isn't one this driver knows`);
    try {
      this.logger?.debug(`sending feature report: ${buffer.toHex()}`, "AttackSharkX11-sendFeatureReport");
      return await this.transport.sendFeatureReport(buffer);
    } catch (err) {
      this.logger?.error(`failed to send feature report: ${buffer.toHex()}`, "AttackSharkX11-sendFeatureReport");
      throw new ControlTransferError("Control transfer failed", { cause: err });
    }
  }
  async requestReadPermission(reportId, packetLengthRead, parameter = 1) {
    if (!this.transport) {
      throw new DriverError("You have to open the device first");
    }
    const PERMISSION_COMMAND = 160 /* PERMISSION_COMMAND */;
    const RESPONSE_LENGTH = 8;
    const PERMISSION_GRANTED_STATUS = 1;
    const READ_PERMISSION_DELAY_MS = 250;
    const LOG_TAG = "AttackSharkX11-getFeatureReport";
    try {
      const requestBuffer = new Uint8Array([
        PERMISSION_COMMAND,
        reportId,
        packetLengthRead,
        0,
        parameter,
        0,
        0,
        0
      ]);
      this.logger?.debug(`sent permission request with buffer: ${requestBuffer.toHex()}`, LOG_TAG);
      await this.sendFeatureReport(requestBuffer);
      await delay(READ_PERMISSION_DELAY_MS);
      const responseBuffer = await this.transport.getFeatureReport(PERMISSION_COMMAND, RESPONSE_LENGTH);
      if (responseBuffer[1] !== PERMISSION_GRANTED_STATUS) {
        throw new DriverError(`Something went wrong, and the firmware did not enable reading of reportId: ${hex(reportId)}`, { cause: responseBuffer });
      }
      this.logger?.info(`permission granted by report id ${hex(reportId)}`, LOG_TAG);
      this.hasReadPermission = true;
    } catch (error) {
      if (error instanceof DriverError) {
        throw error;
      }
      throw new DriverError(`failed to request read permission: ${error}`, { cause: error });
    }
  }
  async getFeatureReport(reportId, reportLengthRead, parameter = 1) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    try {
      if (!this.hasReadPermission)
        await this.requestReadPermission(reportId, reportLengthRead, parameter);
      this.logger?.info(`retrieving data for report id: ${hex(reportId)}, parameter: ${hex(parameter)}`, "AttackSharkX11-getFeatureReport");
      const data = await this.transport.getFeatureReport(reportId, reportLengthRead);
      this.logger?.info(`received buffer from report id ${hex(reportId)}: ${data.toHex()}`, "AttackSharkX11-getFeatureReport");
      return data;
    } catch (err) {
      throw new ControlTransferError("Control transfer (sendFeatureReport) failed", { cause: err });
    } finally {
      this.hasReadPermission = false;
    }
  }
  setPollingRate(options, timeoutMs) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    try {
      const builder = options instanceof PollingRateBuilder ? options : new PollingRateBuilder(options);
      return this.sendCommand(6 /* POLLING_RATE */, builder.build(this.connectionMode), timeoutMs);
    } catch (err) {
      throw new SendCommandError(`failed to set polling rate`, { cause: err });
    }
  }
  setButtonMapping(config, timeoutMs) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    try {
      const builder = config instanceof ButtonMappingBuilder ? config : new ButtonMappingBuilder(config);
      return this.sendCommand(8 /* BUTTON_MAPPING */, builder.build(this.connectionMode), timeoutMs);
    } catch (err) {
      throw new SendCommandError(`failed to set button mapping`, { cause: err });
    }
  }
  setLightingSettings(options, timeoutMs) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    try {
      const builder = options instanceof LightingSettingsBuilder ? options : new LightingSettingsBuilder(options);
      return this.sendCommand(5 /* LIGHTING_SETTINGS */, builder.build(this.connectionMode), timeoutMs);
    } catch (err) {
      throw new SendCommandError(`failed to set lighting settings`, { cause: err });
    }
  }
  async setMacro(options, timeoutMs) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    try {
      const builder = options instanceof MacroBuilder ? options : new MacroBuilder(options);
      const buffers = builder.build(this.connectionMode);
      for (const buffer of buffers) {
        const confirmation = await this.sendCommand(9 /* MACRO */, buffer, timeoutMs);
        if (confirmation !== 0 /* Success */)
          return confirmation;
      }
      return 0 /* Success */;
    } catch (err) {
      throw new SendCommandError(`failed to set macro`, { cause: err });
    }
  }
  setProfileSettings(options, timeoutMs) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const builder = options instanceof ProfileSettingsBuilder ? options : new ProfileSettingsBuilder(options);
    return this.sendCommand(12 /* PROFILE_SETTING */, builder.build(this.connectionMode), timeoutMs);
  }
  setDpi(options, timeoutMs) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const builder = options instanceof DpiBuilder ? options : new DpiBuilder(options);
    return this.sendCommand(4 /* DPI */, builder.build(this.connectionMode), timeoutMs);
  }
  async getDpi() {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const response = await this.getFeatureReport(4 /* DPI */, 56 /* DPI */);
    return handleResponseDpi(response);
  }
  async getProfileSettings() {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const response = await this.getFeatureReport(12 /* PROFILE_SETTING */, 10 /* PROFILE_SETTING */, 0);
    return handleProfileSettings(response);
  }
  async getButtonMapping(profileId = 1) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const response = await this.getFeatureReport(8 /* BUTTON_MAPPING */, 59 /* BUTTON_MAPPING */, profileId);
    return handleResponseButtonMapping(response);
  }
  async getMacro(macroId) {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const response = await this.getFeatureReport(9 /* MACRO */, 131 /* MACRO */, macroId);
    return handleMacroResponse(response);
  }
  async getPollingRate() {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const response = await this.getFeatureReport(6 /* POLLING_RATE */, 9 /* POLLING_RATE */);
    return handleResponsePollingRate(response);
  }
  async getLightingSettings() {
    if (!this.transport)
      throw new DriverError("You have to open the device first");
    const response = await this.getFeatureReport(5 /* LIGHTING_SETTINGS */, 15 /* LIGHTING_SETTINGS */);
    return handleResponseLightingSettings(response);
  }
  async initializeProfile(config) {
    const check = (what, confirmation) => {
      if (confirmation !== 0 /* Success */)
        throw new SendCommandError(`the mouse rejected the ${what} while initializing profile ${config.profileId}`);
    };
    check("profile settings", await this.setProfileSettings({
      currentProfileId: config.currentProfileId,
      maxProfileCount: config.maxProfileCount
    }, config.timeoutMs));
    check("DPI settings", await this.setDpi({ profileId: config.profileId }, config.timeoutMs));
    check("lighting settings", await this.setLightingSettings({ profileId: config.profileId }, config.timeoutMs));
    check("polling rate", await this.setPollingRate({ profileId: config.profileId }, config.timeoutMs));
    check("button mapping", await this.setButtonMapping({ profileId: config.profileId }, config.timeoutMs));
  }
  [Symbol.asyncDispose]() {
    return this.close();
  }
}
// ../ref/attack-shark-x11-driver/src/tables/dpi-map.ts
var DPI_3311 = [
  1,
  2,
  3,
  4,
  5,
  6,
  8,
  9,
  10,
  11,
  12,
  14,
  15,
  16,
  17,
  18,
  19,
  21,
  22,
  23,
  24,
  25,
  27,
  28,
  29,
  30,
  31,
  32,
  34,
  35,
  36,
  37,
  38,
  39,
  41,
  42,
  43,
  44,
  45,
  47,
  48,
  49,
  50,
  51,
  52,
  54,
  55,
  56,
  57,
  58,
  59,
  61,
  62,
  63,
  64,
  65,
  67,
  68,
  69,
  70,
  71,
  72,
  74,
  75,
  76,
  77,
  78,
  79,
  81,
  82,
  83,
  84,
  85,
  87,
  88,
  89,
  90,
  91,
  92,
  94,
  95,
  96,
  97,
  98,
  99,
  101,
  102,
  103,
  104,
  105,
  107,
  108,
  109,
  110,
  111,
  112,
  114,
  115,
  116,
  117,
  118,
  119,
  121,
  122,
  123,
  124,
  125,
  127,
  128,
  129,
  130,
  131,
  132,
  134,
  135,
  136,
  137,
  138,
  139,
  141,
  142,
  143,
  144,
  145,
  147,
  148,
  149,
  150,
  151,
  152,
  154,
  155,
  156,
  157,
  158,
  159,
  161,
  162,
  163,
  164,
  165,
  167,
  168,
  169,
  170,
  171,
  172,
  174,
  175,
  176,
  177,
  178,
  179,
  181,
  182,
  183,
  184,
  185,
  187,
  188,
  189,
  190,
  191,
  192,
  194,
  195,
  196,
  197,
  198,
  199,
  201,
  202,
  203,
  204,
  205,
  207,
  208,
  209,
  210,
  211,
  212,
  214,
  215,
  216,
  217,
  218,
  219,
  221,
  222,
  223,
  224,
  225,
  227,
  228,
  229,
  230,
  231,
  232,
  234,
  235,
  118,
  119,
  121,
  122,
  123,
  124,
  125,
  127,
  128,
  129,
  130,
  131,
  132,
  134,
  135,
  136,
  137,
  138,
  139,
  141
];

// ../ref/attack-shark-x11-driver/src/protocols/DpiBuilder.ts
var DPIChangeIndication;
((DPIChangeIndication) => {
  DPIChangeIndication[DPIChangeIndication["Blinking"] = 1] = "Blinking";
  DPIChangeIndication[DPIChangeIndication["Static"] = 2] = "Static";
  DPIChangeIndication[DPIChangeIndication["Disabled"] = 3] = "Disabled";
})(DPIChangeIndication ||= {});
var dpiBuilderDefaultOptions = {
  profileId: 1,
  angleSnap: false,
  currentStage: 2,
  liftOffDistance: 0,
  motionSync: false,
  rippleControl: true,
  bitmaskActiveStages: 63,
  dpiValues: [800, 1600, 2400, 3200, 5000, 22000, 0, 0],
  dpiColors: [
    { r: 255, g: 0, b: 0 },
    { r: 0, g: 255, b: 0 },
    { r: 0, g: 0, b: 255 },
    { r: 255, g: 255, b: 0 },
    { r: 0, g: 255, b: 255 },
    { r: 255, g: 0, b: 255 },
    { r: 255, g: 64, b: 0 },
    { r: 255, g: 255, b: 255 }
  ],
  dpiIndicatorMode: 2 /* Static */
};

class DpiBuilder {
  buffer = Buffer.alloc(56 /* DPI */);
  view = new DataView(this.buffer.buffer);
  profileId = dpiBuilderDefaultOptions.profileId;
  liftOffDistance = dpiBuilderDefaultOptions.liftOffDistance;
  motionSync = dpiBuilderDefaultOptions.motionSync;
  angleSnap = dpiBuilderDefaultOptions.angleSnap;
  rippleControl = dpiBuilderDefaultOptions.rippleControl;
  currentStage = dpiBuilderDefaultOptions.currentStage;
  activeStages = dpiBuilderDefaultOptions.bitmaskActiveStages;
  dpiValues = [...dpiBuilderDefaultOptions.dpiValues];
  dpiColors = [...dpiBuilderDefaultOptions.dpiColors];
  dpiIndicatorMode = dpiBuilderDefaultOptions.dpiIndicatorMode;
  constructor(options) {
    this.view.setInt8(0, 4 /* DPI */);
    this.view.setInt8(1, 56 /* DPI */);
    this.view.setInt8(2, 1);
    this.view.setInt8(3, 0);
    this.view.setInt8(4, 1);
    this.view.setInt8(5, 63);
    this.view.setInt8(6, 32);
    this.view.setInt8(7, 32);
    this.view.setInt8(8, 18);
    this.view.setInt8(9, 37);
    this.view.setInt8(10, 56);
    this.view.setInt8(11, 75);
    this.view.setInt8(12, 117);
    this.view.setInt8(13, 129);
    this.view.setInt8(14, 0);
    this.view.setInt8(15, 0);
    this.view.setInt8(16, 0);
    this.view.setInt8(17, 0);
    this.view.setInt8(18, 0);
    this.view.setInt8(19, 0);
    this.view.setInt8(20, 0);
    this.view.setInt8(21, 1);
    this.view.setInt8(22, 0);
    this.view.setInt8(23, 0);
    this.view.setInt8(24, 2);
    this.view.setInt8(25, 255);
    this.view.setInt8(26, 0);
    this.view.setInt8(27, 0);
    this.view.setInt8(28, 0);
    this.view.setInt8(29, 255);
    this.view.setInt8(30, 0);
    this.view.setInt8(31, 0);
    this.view.setInt8(32, 0);
    this.view.setInt8(33, 255);
    this.view.setInt8(34, 255);
    this.view.setInt8(35, 255);
    this.view.setInt8(36, 0);
    this.view.setInt8(37, 0);
    this.view.setInt8(38, 255);
    this.view.setInt8(39, 255);
    this.view.setInt8(40, 255);
    this.view.setInt8(41, 0);
    this.view.setInt8(42, 255);
    this.view.setInt8(43, 255);
    this.view.setInt8(44, 64);
    this.view.setInt8(45, 0);
    this.view.setInt8(46, 255);
    this.view.setInt8(47, 255);
    this.view.setInt8(48, 255);
    this.view.setInt8(49, 3 /* Disabled */);
    this.view.setInt8(50, 15);
    this.view.setInt8(51, 104);
    this.view.setInt8(52, 0);
    this.view.setInt8(53, 0);
    this.view.setInt8(54, 0);
    this.view.setInt8(55, 0);
    if (!options)
      return;
    if (options.profileId !== undefined)
      this.setProfileId(options.profileId);
    if (options.liftOffDistance !== undefined)
      this.setLiftOffDistance(options.liftOffDistance);
    if (options.motionSync !== undefined)
      this.setMotionSync(options.motionSync);
    if (options.angleSnap !== undefined)
      this.setAngleSnap(options.angleSnap);
    if (options.rippleControl !== undefined)
      this.setRippleControl(options.rippleControl);
    if (options.activeStages !== undefined)
      this.setActiveStages(options.activeStages);
    if (options.currentStage !== undefined)
      this.setCurrentStage(options.currentStage);
    if (options.dpiValues !== undefined) {
      for (let i = 0;i < 8; i++) {
        this.setDpiValue(i + 1, options.dpiValues[i] ?? 0);
      }
    }
    if (options.dpiColors !== undefined) {
      for (let i = 0;i < 8; i++) {
        this.setRGB(i + 1, options.dpiColors[i] ?? { r: 0, g: 0, b: 0 });
      }
    }
    if (options.dpiIndicatorMode !== undefined)
      this.setDPIChangeIndication(options.dpiIndicatorMode);
  }
  getProfileId() {
    return this.profileId;
  }
  setProfileId(id) {
    this.profileId = id;
    this.view.setInt8(2, id);
    return this;
  }
  getLiftOffDistance() {
    return this.liftOffDistance;
  }
  setLiftOffDistance(lift) {
    this.liftOffDistance = lift;
    const lodAndAngleSnappingByte = this.view.getUint8(3);
    const angleSnap = lodAndAngleSnappingByte & 15;
    this.view.setInt8(3, lift << 4 | angleSnap);
    return this;
  }
  getMotionSync() {
    return this.motionSync;
  }
  setMotionSync(toggle) {
    this.motionSync = toggle;
    const motionSyncAndRippleControl = this.view.getUint8(4);
    const rippleControl = motionSyncAndRippleControl & 15;
    const toggleToByte = toggle ? 1 : 0;
    this.view.setInt8(4, toggleToByte << 4 | rippleControl);
    return this;
  }
  getAngleSnap() {
    return this.angleSnap;
  }
  setAngleSnap(toggle) {
    this.angleSnap = toggle;
    const liftOffDistanceAndAngleSnapByte = this.view.getUint8(3);
    const liftOffDistance = liftOffDistanceAndAngleSnapByte & 240;
    const toggleToByte = toggle ? 1 : 0;
    this.view.setInt8(3, liftOffDistance | toggleToByte);
    return this;
  }
  getRippleControl() {
    return this.rippleControl;
  }
  setRippleControl(toggle) {
    this.rippleControl = toggle;
    const motionSyncAndRippleControl = this.view.getUint8(4);
    const motionSync = motionSyncAndRippleControl & 240;
    const toggleToByte = toggle ? 1 : 0;
    this.view.setInt8(4, motionSync | toggleToByte);
    return this;
  }
  getActiveStages() {
    return this.activeStages;
  }
  setActiveStages(stages) {
    this.activeStages = stages;
    this.view.setInt8(5, stages);
    return this;
  }
  getCurrentStage() {
    return this.currentStage;
  }
  setCurrentStage(stage) {
    this.currentStage = stage;
    this.view.setInt8(24, stage);
    return this;
  }
  getDpiValue(stage) {
    return this.dpiValues[stage - 1] ?? 0;
  }
  getDpiValues() {
    return [...this.dpiValues];
  }
  setDpiValue(stage, dpi) {
    this.dpiValues[stage - 1] = dpi;
    const [lowByte, highByte] = convertDpiToBytes(dpi);
    const stageIdx = stage - 1;
    this.view.setUint8(8 + stageIdx, lowByte);
    this.view.setUint8(16 + stageIdx, highByte);
    let doubleFlags = this.view.getUint8(6);
    let tripleFlags = this.view.getUint8(7);
    if (dpi > 12000 && dpi < 24000) {
      doubleFlags |= 1 << stageIdx;
    } else {
      doubleFlags &= ~(1 << stageIdx);
    }
    if (dpi >= 24100 && dpi <= 25000) {
      tripleFlags |= 1 << stageIdx;
    } else {
      tripleFlags &= ~(1 << stageIdx);
    }
    if (dpi < 12000) {
      doubleFlags &= ~(1 << stageIdx);
      tripleFlags &= ~(1 << stageIdx);
    }
    this.view.setUint8(6, doubleFlags);
    this.view.setUint8(7, tripleFlags);
    return this;
  }
  getRGB(stage) {
    return this.dpiColors[stage - 1] ?? { r: 0, g: 0, b: 0 };
  }
  getDpiColors() {
    return [...this.dpiColors];
  }
  setRGB(stage, rgb) {
    this.dpiColors[stage - 1] = rgb;
    switch (stage) {
      case 1: {
        this.buffer[25] = rgb.r;
        this.buffer[26] = rgb.g;
        this.buffer[27] = rgb.b;
        break;
      }
      case 2: {
        this.buffer[28] = rgb.r;
        this.buffer[29] = rgb.g;
        this.buffer[30] = rgb.b;
        break;
      }
      case 3: {
        this.buffer[31] = rgb.r;
        this.buffer[32] = rgb.g;
        this.buffer[33] = rgb.b;
        break;
      }
      case 4: {
        this.buffer[34] = rgb.r;
        this.buffer[35] = rgb.g;
        this.buffer[36] = rgb.b;
        break;
      }
      case 5: {
        this.buffer[37] = rgb.r;
        this.buffer[38] = rgb.g;
        this.buffer[39] = rgb.b;
        break;
      }
      case 6: {
        this.buffer[40] = rgb.r;
        this.buffer[41] = rgb.g;
        this.buffer[42] = rgb.b;
        break;
      }
      case 7: {
        this.buffer[43] = rgb.r;
        this.buffer[44] = rgb.g;
        this.buffer[45] = rgb.b;
        break;
      }
      case 8: {
        this.buffer[46] = rgb.r;
        this.buffer[47] = rgb.g;
        this.buffer[48] = rgb.b;
        break;
      }
      default: {
        throw new ParamsError("stage", `Invalid stage: ${stage}`);
      }
    }
    return this;
  }
  setDPIChangeIndication(indication) {
    this.dpiIndicatorMode = indication;
    this.view.setInt8(49, this.dpiIndicatorMode);
    return this;
  }
  getDPIChangeIndication() {
    const dpiIndicatorMode = this.view.getUint8(49);
    if (dpiIndicatorMode < 1 || dpiIndicatorMode > 3)
      throw new ParamsError("dpiIndicatorMode", `Invalid DPI indicator mode: ${dpiIndicatorMode}`);
    this.dpiIndicatorMode = dpiIndicatorMode;
    return this.dpiIndicatorMode;
  }
  calculateChecksum() {
    let sum = 0;
    for (let i = 3;i <= 49; i++) {
      sum += this.buffer[i] ?? 0;
    }
    this.view.setInt16(50, sum);
    return this;
  }
  build(mode) {
    this.calculateChecksum();
    return mode === 64085 /* Wired */ ? this.buffer.subarray(0, 52) : this.buffer; // wired report 0x04 is 51 bytes + id: keep both checksum bytes
  }
  toHexString() {
    return this.buffer.toString("hex");
  }
}
function convertDpiToBytes(value) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`Invalid DPI value: ${value}`);
  }
  const valueClamped = value < 50 ? 50 : value;
  let dpi = valueClamped;
  if (valueClamped >= 24100 && valueClamped <= 25000) {
    dpi = Math.max(8000, Math.min(8500, Math.round(valueClamped / 3)));
  } else if (valueClamped > 24000) {
    dpi = 8500;
  } else if (valueClamped > 12000) {
    dpi = Math.round(valueClamped / 2);
  }
  if (dpi <= 1e4) {
    dpi = Math.min(1e4, Math.max(50, Math.round(dpi / 50) * 50));
  } else {
    dpi = Math.max(10100, Math.round(dpi / 100) * 100);
  }
  const highByte = dpi <= 1e4 ? 0 : 1;
  const index = dpi <= 1e4 ? (dpi - 50) / 50 : 200 + (dpi - 10100) / 100;
  const lowByte = DPI_3311[index];
  if (!Number.isInteger(index) || lowByte === undefined) {
    throw new RangeError(`Unsupported DPI: ${dpi}`);
  }
  return [lowByte, highByte];
}
// ../ref/attack-shark-x11-driver/src/utils/repeat.ts
function describeValue2(value) {
  if (value === null) {
    return "null";
  }
  if (value === undefined) {
    return "undefined";
  }
  if (typeof value === "object") {
    return value.constructor?.name ?? "object";
  }
  return `${typeof value} (${String(value)})`;
}
function assertValidTimes(times) {
  if (typeof times !== "number") {
    throw new TypeError(`times must be a number; received ${describeValue2(times)}.`);
  }
  if (Number.isNaN(times)) {
    throw new RangeError("times must be a non-negative safe integer; received NaN.");
  }
  if (!Number.isFinite(times)) {
    throw new RangeError(`times must be a finite number; received ${times}.`);
  }
  if (!Number.isInteger(times)) {
    throw new RangeError(`times must be an integer; received ${times}.`);
  }
  if (times < 0) {
    throw new RangeError(`times must be a non-negative integer; received ${times}.`);
  }
  if (!Number.isSafeInteger(times)) {
    throw new RangeError(`times must be a safe integer (<= ${Number.MAX_SAFE_INTEGER}); received ${times}.`);
  }
}
function assertValidAction(action) {
  if (typeof action !== "function") {
    throw new TypeError(`action must be a function; received ${describeValue2(action)}.`);
  }
}
function repeat(times, action) {
  assertValidTimes(times);
  assertValidAction(action);
  for (let i = 0;i < times; i++) {
    action(i, times);
  }
}

// ../ref/attack-shark-x11-driver/src/structures/SlotButton.ts
class SlotButton {
  firmwareAction;
  modifiers;
  usageId;
  constructor(firmwareAction, modifiers = 0, usageId = 0) {
    this.firmwareAction = firmwareAction;
    this.modifiers = modifiers;
    this.usageId = usageId;
  }
  getFirmwareAction() {
    return this.firmwareAction;
  }
  getModifiers() {
    if (typeof this.modifiers === "number")
      return this.modifiers;
    return this.modifiers;
  }
  getKeyboardUsage() {
    if (typeof this.usageId !== "number" && "keycode" in this.usageId) {
      const usageId = keyboardKeypadPage[this.usageId.keyCode];
      if (!usageId) {
        if (keyboardKeypadPage[0])
          return keyboardKeypadPage[0];
        throw new Error(`Invalid key code: ${this.usageId}`);
      }
    }
    return this.usageId;
  }
  toString() {
    return `firmwareAction: ${hex(this.firmwareAction)}, modifiers: ${hex(this.modifiers)}, usageId: ${typeof this.usageId === "number" ? hex(this.usageId) : hex(this.usageId.keyCode)}`;
  }
}

// ../ref/attack-shark-x11-driver/src/protocols/ButtonMappingBuilder.ts
var ButtonMapping;
((ButtonMapping) => {
  ButtonMapping[ButtonMapping["Slot1"] = 1] = "Slot1";
  ButtonMapping[ButtonMapping["Slot2"] = 2] = "Slot2";
  ButtonMapping[ButtonMapping["Slot3"] = 3] = "Slot3";
  ButtonMapping[ButtonMapping["Slot4"] = 4] = "Slot4";
  ButtonMapping[ButtonMapping["Slot5"] = 5] = "Slot5";
  ButtonMapping[ButtonMapping["Slot6"] = 6] = "Slot6";
  ButtonMapping[ButtonMapping["Slot7"] = 7] = "Slot7";
  ButtonMapping[ButtonMapping["Slot8"] = 8] = "Slot8";
  ButtonMapping[ButtonMapping["Slot9"] = 9] = "Slot9";
  ButtonMapping[ButtonMapping["Slot10"] = 10] = "Slot10";
  ButtonMapping[ButtonMapping["Slot11"] = 11] = "Slot11";
  ButtonMapping[ButtonMapping["Slot12"] = 12] = "Slot12";
  ButtonMapping[ButtonMapping["Slot13"] = 13] = "Slot13";
  ButtonMapping[ButtonMapping["Slot14"] = 14] = "Slot14";
  ButtonMapping[ButtonMapping["Slot15"] = 15] = "Slot15";
  ButtonMapping[ButtonMapping["Slot16"] = 16] = "Slot16";
  ButtonMapping[ButtonMapping["Slot17"] = 17] = "Slot17";
  ButtonMapping[ButtonMapping["Slot18"] = 18] = "Slot18";
})(ButtonMapping ||= {});
var buttonMappingToOffset = {
  [1 /* Slot1 */]: 3,
  [2 /* Slot2 */]: 6,
  [3 /* Slot3 */]: 9,
  [4 /* Slot4 */]: 12,
  [5 /* Slot5 */]: 15,
  [6 /* Slot6 */]: 18,
  [7 /* Slot7 */]: 21,
  [8 /* Slot8 */]: 24,
  [9 /* Slot9 */]: 27,
  [10 /* Slot10 */]: 30,
  [11 /* Slot11 */]: 33,
  [12 /* Slot12 */]: 36,
  [13 /* Slot13 */]: 39,
  [14 /* Slot14 */]: 42,
  [15 /* Slot15 */]: 45,
  [16 /* Slot16 */]: 48,
  [17 /* Slot17 */]: 51,
  [18 /* Slot18 */]: 54
};
var defaultSlots = [
  new SlotButton(2 /* LEFT_CLICK */, 0, 0),
  new SlotButton(3 /* RIGHT_CLICK */, 0, 0),
  new SlotButton(4 /* MIDDLE_CLICK */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(13 /* DPI_CYCLE */, 0, 0),
  new SlotButton(6 /* FORWARD */, 0, 0),
  new SlotButton(5 /* BACKWARD */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(1 /* DISABLE_BUTTON */, 0, 0),
  new SlotButton(9 /* SCROLL_UP */, 0, 0),
  new SlotButton(10 /* SCROLL_DOWN */, 0, 0)
];

class ButtonMappingBuilder {
  _buffer = new Uint8Array(59 /* BUTTON_MAPPING */).fill(0);
  _view = new DataView(this._buffer.buffer, this._buffer.byteOffset, this._buffer.byteLength);
  _profileId = 1;
  _slots = defaultSlots;
  constructor(options) {
    this._view.setInt8(0, 8 /* BUTTON_MAPPING */);
    this._view.setInt8(1, 59 /* BUTTON_MAPPING */);
    this._view.setInt8(2, this._profileId);
    this.setProfileId(options?.profileId ?? this._profileId);
    this.setButton(1 /* Slot1 */, options?.slot1 ?? this._slots[0]);
    this.setButton(2 /* Slot2 */, options?.slot2 ?? this._slots[1]);
    this.setButton(3 /* Slot3 */, options?.slot3 ?? this._slots[2]);
    this.setButton(4 /* Slot4 */, options?.slot4 ?? this._slots[3]);
    this.setButton(5 /* Slot5 */, options?.slot5 ?? this._slots[4]);
    this.setButton(6 /* Slot6 */, options?.slot6 ?? this._slots[5]);
    this.setButton(7 /* Slot7 */, options?.slot7 ?? this._slots[6]);
    this.setButton(8 /* Slot8 */, options?.slot8 ?? this._slots[7]);
    this.setButton(9 /* Slot9 */, options?.slot9 ?? this._slots[8]);
    this.setButton(10 /* Slot10 */, options?.slot10 ?? this._slots[9]);
    this.setButton(11 /* Slot11 */, options?.slot11 ?? this._slots[10]);
    this.setButton(12 /* Slot12 */, options?.slot12 ?? this._slots[11]);
    this.setButton(13 /* Slot13 */, options?.slot13 ?? this._slots[12]);
    this.setButton(14 /* Slot14 */, options?.slot14 ?? this._slots[13]);
    this.setButton(15 /* Slot15 */, options?.slot15 ?? this._slots[14]);
    this.setButton(16 /* Slot16 */, options?.slot16 ?? this._slots[15]);
    this.setButton(17 /* Slot17 */, options?.slot17 ?? this._slots[16]);
    this.setButton(18 /* Slot18 */, options?.slot18 ?? this._slots[17]);
  }
  setProfileId(id) {
    this._profileId = id;
    this._view.setInt8(2, id);
    return this;
  }
  getProfileId() {
    this._profileId = this._view.getInt8(2);
    return this._profileId;
  }
  setButton(button, slot) {
    const offset = buttonMappingToOffset[button];
    if (!offset)
      throw new ParamsError("button", "Invalid button");
    this.setSlot(offset, slot.getFirmwareAction(), slot.getModifiers(), slot.getKeyboardUsage());
    return this;
  }
  getButton(button) {
    const offset = buttonMappingToOffset[button];
    if (!offset)
      throw new ParamsError("button", "Invalid button");
    const firmwareActionByte = this._view.getUint8(offset);
    const modifiersByte = this._view.getUint8(offset + 1);
    const usageIdByte = this._view.getUint8(offset + 2);
    const tryGetUsageId = keyboardKeypadPage[usageIdByte] ?? usageIdByte;
    return new SlotButton(firmwareActionByte, modifiersByte, tryGetUsageId);
  }
  setSlot(offset, firmwareAction, modifiers = 0, usageId = 0) {
    this._view.setInt8(offset, firmwareAction);
    this._view.setInt8(offset + 1, modifiers);
    if (typeof usageId === "number") {
      this._view.setInt8(offset + 2, usageId);
    } else {
      this._view.setInt8(offset + 2, usageId.keyCode);
    }
  }
  updateChecksum() {
    let checksum = 0;
    repeat(54, (i) => {
      checksum += this._view.getUint8(3 + i);
    });
    this._view.setUint16(57, checksum & 65535);
    return this;
  }
  build(_mode) {
    this.updateChecksum();
    return this._buffer;
  }
  toHexString() {
    return this._buffer.toHex();
  }
}
// ../ref/attack-shark-x11-driver/src/protocols/PollingRateBuilder.ts
var Rate;
((Rate) => {
  Rate[Rate["PowerSaving"] = 125] = "PowerSaving";
  Rate[Rate["Office"] = 250] = "Office";
  Rate[Rate["Gaming"] = 500] = "Gaming";
  Rate[Rate["ESports"] = 1000] = "ESports";
})(Rate ||= {});
var rateToHex = {
  [125 /* PowerSaving */]: 8,
  [250 /* Office */]: 4,
  [500 /* Gaming */]: 2,
  [1000 /* ESports */]: 1
};

class PollingRateBuilder {
  _buffer = new Uint8Array(9).fill(0);
  _view = new DataView(this._buffer.buffer, this._buffer.byteOffset, this._buffer.byteLength);
  _profileId = 1;
  _rate = 1000 /* ESports */;
  constructor(options) {
    this._view.setInt8(0, 6 /* POLLING_RATE */);
    this._view.setInt8(1, 9 /* POLLING_RATE */);
    this.setProfileId(options?.profileId ? options.profileId : this._profileId);
    this.setRate(options?.rate ? options.rate : this._rate);
  }
  setProfileId(id) {
    this._profileId = id;
    this._view.setInt8(2, id);
    return this;
  }
  getProfileId() {
    return this._profileId;
  }
  calculateChecksum() {
    const rate = this._view.getUint8(3);
    this._view.setInt8(4, rate ^ 255);
  }
  setRate(rate) {
    this._rate = rate;
    const rateHex = rateToHex[rate];
    if (!rateHex)
      throw new ParamsError("rate", `Unsupported Polling Rate: ${rate}`);
    this._view.setInt8(3, rateHex);
    return this;
  }
  build(_mode) {
    this.calculateChecksum();
    return this._buffer;
  }
  toHexString() {
    return this._buffer.toHex();
  }
}
// ../ref/attack-shark-x11-driver/src/protocols/LightingSettingsBuilder.ts
var LightMode;
((LightMode) => {
  LightMode[LightMode["Off"] = 0] = "Off";
  LightMode[LightMode["Static"] = 1] = "Static";
  LightMode[LightMode["Breathing"] = 2] = "Breathing";
  LightMode[LightMode["Neon"] = 3] = "Neon";
  LightMode[LightMode["ColorBreathing"] = 4] = "ColorBreathing";
  LightMode[LightMode["StaticDpi"] = 5] = "StaticDpi";
  LightMode[LightMode["BreathingDpi"] = 6] = "BreathingDpi";
})(LightMode ||= {});
var lightingSettingsDefaultOptions = {
  profileId: 1,
  lightMode: 0 /* Off */,
  rgb: { r: 0, g: 255, b: 0 },
  ledSpeed: 3,
  sleepTime: 0.5,
  deepSleepTime: 10,
  keyResponse: 8,
  brightnessLevel: 8
};
var sleepTimeLut = [
  0.5,
  1,
  1.5,
  2,
  2.5,
  3,
  3.5,
  4,
  4.5,
  5,
  5.5,
  6,
  6.5,
  7,
  7.5,
  8,
  8.5,
  9,
  9.5,
  10,
  10.5,
  11,
  11.5,
  12,
  12.5,
  13,
  13.5,
  14,
  14.5,
  15,
  15.5,
  16,
  16.5,
  17,
  17.5,
  18,
  18.5,
  19,
  19.5,
  20,
  20.5,
  21,
  21.5,
  22,
  22.5,
  23,
  23.5,
  24,
  24.5,
  25,
  25.5,
  26,
  26.5,
  27,
  27.5,
  28,
  28.5,
  29,
  29.5,
  30
];

class LightingSettingsBuilder {
  buffer = Buffer2.alloc(15);
  view = new DataView(this.buffer.buffer);
  profileId = lightingSettingsDefaultOptions.profileId;
  ledSpeed = lightingSettingsDefaultOptions.ledSpeed;
  lightMode = lightingSettingsDefaultOptions.lightMode;
  deepSleepTime = lightingSettingsDefaultOptions.deepSleepTime;
  sleepTime = lightingSettingsDefaultOptions.sleepTime;
  brightnessLevel = lightingSettingsDefaultOptions.brightnessLevel;
  rgb = lightingSettingsDefaultOptions.rgb;
  keyResponse = lightingSettingsDefaultOptions.keyResponse;
  constructor(options) {
    this.view.setInt8(0, 5);
    this.view.setInt8(1, 15);
    this.view.setInt8(2, 1);
    this.view.setInt8(3, 0);
    this.view.setInt8(4, 3);
    this.view.setInt8(5, 168);
    this.view.setInt8(6, 0);
    this.view.setInt8(7, 255);
    this.view.setInt8(8, 0);
    this.view.setInt8(9, 1);
    this.view.setInt8(10, 4);
    this.view.setInt8(11, 1);
    this.view.setInt8(12, 175);
    this.view.setInt8(13, 0);
    this.view.setInt8(14, 0);
    const config = { ...lightingSettingsDefaultOptions, ...options };
    if (config.profileId !== undefined)
      this.setProfileId(config.profileId);
    if (config.lightMode !== undefined)
      this.setLightMode(config.lightMode);
    if (config.deepSleepTime !== undefined)
      this.setDeepSleep(config.deepSleepTime);
    if (config.ledSpeed !== undefined)
      this.setLedSpeed(config.ledSpeed);
    if (config.rgb !== undefined)
      this.setRgb(config.rgb);
    if (config.keyResponse !== undefined)
      this.setKeyResponse(config.keyResponse);
    if (config.sleepTime !== undefined)
      this.setSleep(config.sleepTime);
    if (config.brightnessLevel !== undefined)
      this.setBrightnessLevel(config.brightnessLevel);
  }
  setProfileId(id) {
    this.profileId = id;
    this.view.setInt8(2, id);
    return this;
  }
  setLightMode(mode) {
    this.lightMode = mode;
    this.view.setInt8(3, mode << 4);
    return this;
  }
  getLightMode() {
    const lightMode = this.view.getUint8(3);
    return lightMode >> 4;
  }
  setBrightnessLevel(brightnessLevel) {
    this.brightnessLevel = brightnessLevel;
    const deepSleepLTimeAndBrightnessLevelByte = this.view.getUint8(5);
    const deepSleepTimeLByte = deepSleepLTimeAndBrightnessLevelByte & 240;
    this.view.setInt8(5, deepSleepTimeLByte | brightnessLevel);
    return this;
  }
  getBrightnessLevel() {
    const deepSleepLTimeAndBrightnessLevelByte = this.view.getUint8(5);
    const brightnessLevel = deepSleepLTimeAndBrightnessLevelByte & 15;
    return brightnessLevel;
  }
  setDeepSleep(minutes) {
    this.deepSleepTime = minutes;
    const deepSleepHTimeAndLedSpeedByte = this.view.getUint8(4);
    const deepSleepLTimeAndBrightnessLevelByte = this.view.getUint8(5);
    const ledSpeedByte = deepSleepHTimeAndLedSpeedByte & 15;
    const brightnessLevel = deepSleepLTimeAndBrightnessLevelByte & 15;
    const iSleepH = minutes & 240;
    const iSleepL = minutes & 15;
    this.view.setInt8(4, iSleepH | ledSpeedByte);
    this.view.setInt8(5, iSleepL << 4 | brightnessLevel);
    return this;
  }
  setLedSpeed(speed) {
    this.ledSpeed = speed;
    const deepSleepHTimeAndLedSpeedByte = this.view.getUint8(4);
    const deepSleepHByte = deepSleepHTimeAndLedSpeedByte & 240;
    this.view.setInt8(4, deepSleepHByte | speed);
    return this;
  }
  setRgb(rgb) {
    this.rgb = rgb;
    this.view.setInt8(6, rgb.r & 255);
    this.view.setInt8(7, rgb.g & 255);
    this.view.setInt8(8, rgb.b & 255);
    return this;
  }
  setSleep(time) {
    this.sleepTime = time;
    this.view.setInt8(9, Math.round(time * 2) & 255);
    return this;
  }
  getSleep() {
    const sleepTimeByte = this.view.getUint8(9);
    const sleepTime = sleepTimeLut[sleepTimeByte - 1];
    if (!sleepTime) {
      throw new ParamsError("sleepTime", "Invalid value");
    }
    this.sleepTime = sleepTime;
    return this.sleepTime;
  }
  setKeyResponse(ms) {
    this.keyResponse = ms;
    if (ms < 4 || ms > 50 || ms % 2 !== 0) {
      throw new ParamsError("keyResponse", "Invalid value (use 4–50ms, step 2)");
    }
    this.view.setInt8(10, ms / 2);
    return this;
  }
  getKeyResponse() {
    const keyResponse = this.view.getUint8(10);
    this.keyResponse = keyResponse * 2;
    return this.keyResponse;
  }
  calculateChecksum() {
    let checksum = 0;
    for (let i = 3;i <= 10; i++) {
      checksum = checksum + this.view.getUint8(i);
    }
    this.view.setInt16(11, checksum);
    return this;
  }
  build(mode) {
    this.calculateChecksum();
    if (mode === 64085 /* Wired */)
      return this.buffer.subarray(0, 13);
    else
      return this.buffer;
  }
  toHexString() {
    return this.buffer.toHex();
  }
}
// ../ref/attack-shark-x11-driver/src/structures/MacroAction.ts
var MacroActionDirection;
((MacroActionDirection) => {
  MacroActionDirection[MacroActionDirection["Pressed"] = 0] = "Pressed";
  MacroActionDirection[MacroActionDirection["Release"] = 128] = "Release";
})(MacroActionDirection ||= {});
var EXTENDED_BYTE_FLAG = 3;
var MacroActionMouseCode;
((MacroActionMouseCode) => {
  MacroActionMouseCode[MacroActionMouseCode["LEFT_BUTTON"] = 241] = "LEFT_BUTTON";
  MacroActionMouseCode[MacroActionMouseCode["RIGHT_BUTTON"] = 242] = "RIGHT_BUTTON";
  MacroActionMouseCode[MacroActionMouseCode["MIDDLE_BUTTON"] = 243] = "MIDDLE_BUTTON";
  MacroActionMouseCode[MacroActionMouseCode["BACK_BUTTON"] = 244] = "BACK_BUTTON";
  MacroActionMouseCode[MacroActionMouseCode["FORWARD_BUTTON"] = 245] = "FORWARD_BUTTON";
})(MacroActionMouseCode ||= {});

class MacroAction {
  _direction = 0 /* Pressed */;
  _button = keyboardKeypadPage[4] ?? 241 /* LEFT_BUTTON */;
  _delayRaw = 10;
  isExtended = false;
  _buffer = new Uint8Array(4);
  _view = new DataView(this._buffer.buffer);
  constructor(options) {
    this.setDirection(options?.direction ?? 0 /* Pressed */);
    this.setButton(options?.button ?? keyboardKeypadPage[4] ?? 241 /* LEFT_BUTTON */);
    this.setDelay(options?.delay ?? 10);
  }
  setDirection(direction) {
    this._direction = direction;
    const byte = this._view.getUint8(0);
    const delay = byte & 127;
    this._view.setUint8(0, this._direction | delay);
    return this;
  }
  getDirection() {
    const byte = this._view.getUint8(0);
    return byte & 128 ? 128 /* Release */ : 0 /* Pressed */;
  }
  setButton(button) {
    this._button = button;
    this._view.setUint8(1, this.buttonToUint8());
    return this;
  }
  getButton() {
    return this._button;
  }
  setDelay(delayMs) {
    if (delayMs < 10 || delayMs > 50000) {
      throw new RangeError("Invalid delayMs value; expected between 10 and 50000, but received " + delayMs);
    }
    this._delayRaw = Math.floor(delayMs / 10) * 10;
    const delayUnits = this._delayRaw / 10;
    if (delayUnits > 127) {
      this.isExtended = true;
      const blocks = Math.floor(this._delayRaw / 200);
      if (blocks > 255) {
        throw new ParamsError("delayMs", `Delay too large: ${this._delayRaw} ms`);
      }
      const remainderMs = this._delayRaw % 200;
      const remainderUnits = remainderMs / 10;
      this._view.setUint8(0, this._direction | remainderUnits);
      this._view.setUint8(1, this.buttonToUint8());
      this._view.setUint8(2, blocks);
      this._view.setUint8(3, EXTENDED_BYTE_FLAG);
    } else {
      this.isExtended = false;
      this._view.setUint8(0, this._direction | delayUnits);
      this._view.setUint8(1, this.buttonToUint8());
    }
    return this;
  }
  buttonToUint8() {
    if (typeof this._button === "number") {
      return this._button;
    } else {
      return keyboardKeypadPage[this._button.keyCode]?.keyCode ?? 0;
    }
  }
  getDelay() {
    return this._delayRaw;
  }
  toBuffer() {
    return this.isExtended ? this._buffer : this._buffer.subarray(0, 2);
  }
}
var MacroAction_default = MacroAction;
// ../ref/attack-shark-x11-driver/src/core/devices.ts
var DeviceId;
((DeviceId) => {
  DeviceId[DeviceId["X3"] = 77] = "X3";
  DeviceId[DeviceId["X3Max"] = 78] = "X3Max";
  DeviceId[DeviceId["X11"] = 85] = "X11";
  DeviceId[DeviceId["R1"] = 16] = "R1";
  DeviceId[DeviceId["X6"] = 133] = "X6";
  DeviceId[DeviceId["M90Pro"] = 48] = "M90Pro";
  DeviceId[DeviceId["G15"] = 67] = "G15";
  DeviceId[DeviceId["M900Mini"] = 61] = "M900Mini";
  DeviceId[DeviceId["M800Mini"] = 43] = "M800Mini";
  DeviceId[DeviceId["In9"] = 66] = "In9";
  DeviceId[DeviceId["IN10"] = 147] = "IN10";
  DeviceId[DeviceId["IN6"] = 65] = "IN6";
  DeviceId[DeviceId["IN6SE"] = 146] = "IN6SE";
  DeviceId[DeviceId["M3"] = 188] = "M3";
  DeviceId[DeviceId["X1"] = 177] = "X1";
  DeviceId[DeviceId["X11Pro"] = 190] = "X11Pro";
  DeviceId[DeviceId["X3Pro"] = 79] = "X3Pro";
  DeviceId[DeviceId["IN9Ultra"] = 144] = "IN9Ultra";
  DeviceId[DeviceId["X11SE"] = 7] = "X11SE";
  DeviceId[DeviceId["G9PRO"] = 201] = "G9PRO";
  DeviceId[DeviceId["G11"] = 119] = "G11";
  DeviceId[DeviceId["Vanguard"] = 195] = "Vanguard";
  DeviceId[DeviceId["INX"] = 153] = "INX";
  DeviceId[DeviceId["X8Plus"] = 6] = "X8Plus";
  DeviceId[DeviceId["X8Pro"] = 8] = "X8Pro";
  DeviceId[DeviceId["G3"] = 4] = "G3";
  DeviceId[DeviceId["G3Pro"] = 14] = "G3Pro";
  DeviceId[DeviceId["X8SE"] = 2] = "X8SE";
  DeviceId[DeviceId["F3"] = 5] = "F3";
  DeviceId[DeviceId["F7"] = 13] = "F7";
  DeviceId[DeviceId["F7Pro"] = 12] = "F7Pro";
  DeviceId[DeviceId["F1"] = 73] = "F1";
  DeviceId[DeviceId["V6"] = 36] = "V6";
  DeviceId[DeviceId["V3Pro"] = 229] = "V3Pro";
  DeviceId[DeviceId["V3"] = 234] = "V3";
  DeviceId[DeviceId["V2MC"] = 101] = "V2MC";
  DeviceId[DeviceId["V2Ultra"] = 98] = "V2Ultra";
  DeviceId[DeviceId["V2Ultra3955"] = 204] = "V2Ultra3955";
  DeviceId[DeviceId["V2MAX"] = 158] = "V2MAX";
  DeviceId[DeviceId["V2"] = 203] = "V2";
  DeviceId[DeviceId["G64"] = 97] = "G64";
  DeviceId[DeviceId["MC031"] = 154] = "MC031";
  DeviceId[DeviceId["G25"] = 108] = "G25";
  DeviceId[DeviceId["M2"] = 44] = "M2";
  DeviceId[DeviceId["DVSE4"] = 109] = "DVSE4";
  DeviceId[DeviceId["MV6"] = 20] = "MV6";
  DeviceId[DeviceId["M740"] = 135] = "M740";
  DeviceId[DeviceId["ATTACK_SHARK_X11_PRO_V2"] = 169] = "ATTACK_SHARK_X11_PRO_V2";
})(DeviceId ||= {});
// ../ref/attack-shark-x11-driver/src/handles/messages/handleCommandConfirmation.ts
var CommandConfirmation;
((CommandConfirmation) => {
  CommandConfirmation[CommandConfirmation["Success"] = 0] = "Success";
  CommandConfirmation[CommandConfirmation["Failure"] = 1] = "Failure";
})(CommandConfirmation ||= {});
function handleCommandConfirmation(params1, params2) {
  if (params1 !== 0 /* Success */ && params1 !== 1 /* Failure */) {
    throw new Error(`[handleCommandConfirmation] - Invalid command confirmation status byte: ${params1}`);
  }
  return {
    reportId: params2,
    status: params1
  };
}
// ../ref/attack-shark-x11-driver/src/handles/messages/handleBatteryMessage.ts
function handleBatteryMessage(params1, params2) {
  const statusByte = params1;
  const percentageByte = params2;
  let batteryStatus;
  if (statusByte === 1 /* NORMAL */)
    batteryStatus = 1 /* NORMAL */;
  else if (statusByte === 3 /* CHARGING_IN_PROGRESS */)
    batteryStatus = 3 /* CHARGING_IN_PROGRESS */;
  else if (statusByte === 2 /* FULLY_CHARGED */)
    batteryStatus = 2 /* FULLY_CHARGED */;
  else
    throw new Error(`[handleBatteryMessage] - Invalid battery status byte: ${statusByte}`);
  return {
    status: batteryStatus,
    percentage: percentageByte
  };
}
// ../ref/attack-shark-x11-driver/src/handles/messages/handleProfileChanged.ts
function handleProfileChanged(params1, _params2) {
  if (params1 >= MAX_PROFILES)
    throw new ParamsError("params1", `Invalid profile byte: ${params1}`);
  return params1 + 1;
}
// ../ref/attack-shark-x11-driver/src/utils/dpi.ts
function convertBytesToDpi(xByte, yByte, isDouble, _isTriple) {
  if (xByte === 0 && yByte === 0)
    return 0;
  let dpiValue;
  if (yByte === 0) {
    const index = DPI_3311.indexOf(xByte);
    dpiValue = index !== -1 ? index * 50 + 50 : 50;
  } else if (yByte === 1) {
    const index = DPI_3311.indexOf(xByte);
    dpiValue = index !== -1 ? index * 100 + 100 : 100;
  } else {
    const combinedIndex = yByte << 8 | xByte;
    const baseIndex = 199;
    const extraIndex = combinedIndex - baseIndex;
    dpiValue = 10100 + extraIndex * 100;
  }
  if (isDouble) {
    if (xByte === 235) {
      return 20100;
    }
    dpiValue *= 2;
  }
  return Math.min(dpiValue, 26000);
}

// ../ref/attack-shark-x11-driver/src/handles/handleResponseDpi.ts
function handleResponseDpi(buffer) {
  if (buffer.length !== 56 /* DPI */)
    throw new Error(`Invalid dpi buffer size; expected ${56 /* DPI */} but received ${buffer.length}`);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const checksumByte = view.getUint16(50);
  let checksum = 0;
  for (let i = 3;i <= 49; i++) {
    checksum += view.getUint8(i);
  }
  if (checksum !== checksumByte)
    throw new Error(`Invalid dpi response checksum; expected: ${checksumByte.toString(16).padStart(4, "0")}, but calculated: ${checksum.toString(16).padStart(4, "0")}`);
  const profileId = view.getUint8(2);
  const liftOffDistanceAndAngleSnapByte = view.getUint8(3);
  const motionSyncAndRippleControl = view.getUint8(4);
  const bitmaskActiveStages = view.getUint8(5);
  const dpiXDoubleFlag = view.getUint8(6);
  const dpiYDoubleFlag = view.getUint8(7);
  const dpiXStage1 = view.getUint8(8);
  const dpiXStage2 = view.getUint8(9);
  const dpiXStage3 = view.getUint8(10);
  const dpiXStage4 = view.getUint8(11);
  const dpiXStage5 = view.getUint8(12);
  const dpiXStage6 = view.getUint8(13);
  const dpiXStage7 = view.getUint8(14);
  const dpiXStage8 = view.getUint8(15);
  const dpiYStage1 = view.getUint8(16);
  const dpiYStage2 = view.getUint8(17);
  const dpiYStage3 = view.getUint8(18);
  const dpiYStage4 = view.getUint8(19);
  const dpiYStage5 = view.getUint8(20);
  const dpiYStage6 = view.getUint8(21);
  const dpiYStage7 = view.getUint8(22);
  const dpiYStage8 = view.getUint8(23);
  const currentStageIndex = view.getUint8(24);
  const stage1color = {
    r: view.getUint8(25),
    g: view.getUint8(26),
    b: view.getUint8(27)
  };
  const stage2color = {
    r: view.getUint8(28),
    g: view.getUint8(29),
    b: view.getUint8(30)
  };
  const stage3color = {
    r: view.getUint8(31),
    g: view.getUint8(32),
    b: view.getUint8(33)
  };
  const stage4color = {
    r: view.getUint8(34),
    g: view.getUint8(35),
    b: view.getUint8(36)
  };
  const stage5color = {
    r: view.getUint8(37),
    g: view.getUint8(38),
    b: view.getUint8(39)
  };
  const stage6color = {
    r: view.getUint8(40),
    g: view.getUint8(41),
    b: view.getUint8(42)
  };
  const stage7color = {
    r: view.getUint8(43),
    g: view.getUint8(44),
    b: view.getUint8(45)
  };
  const stage8color = {
    r: view.getUint8(46),
    g: view.getUint8(47),
    b: view.getUint8(48)
  };
  const response = new DpiBuilder;
  response.setProfileId(profileId);
  const liftOffDistanceByte = (liftOffDistanceAndAngleSnapByte & 240) >> 4;
  const angleSnapByte = liftOffDistanceAndAngleSnapByte & 15;
  let liftOffDistance;
  switch (liftOffDistanceByte) {
    case 0: {
      liftOffDistance = 0;
      break;
    }
    case 1: {
      liftOffDistance = 1;
      break;
    }
    case 2: {
      liftOffDistance = 2;
      break;
    }
    default: {
      liftOffDistance = 0;
    }
  }
  const angleSnap = angleSnapByte === 1;
  const motionSyncByte = (motionSyncAndRippleControl & 240) >> 4;
  const rippleControlByte = motionSyncAndRippleControl & 15;
  const motionSync = motionSyncByte === 1;
  const rippleControl = rippleControlByte === 1;
  response.setLiftOffDistance(liftOffDistance);
  response.setAngleSnap(angleSnap);
  response.setMotionSync(motionSync);
  response.setRippleControl(rippleControl);
  const dpiXSettings = [
    dpiXStage1,
    dpiXStage2,
    dpiXStage3,
    dpiXStage4,
    dpiXStage5,
    dpiXStage6,
    dpiXStage7,
    dpiXStage8
  ];
  const dpiYSettings = [
    dpiYStage1,
    dpiYStage2,
    dpiYStage3,
    dpiYStage4,
    dpiYStage5,
    dpiYStage6,
    dpiYStage7,
    dpiYStage8
  ];
  const colors = [
    stage1color,
    stage2color,
    stage3color,
    stage4color,
    stage5color,
    stage6color,
    stage7color,
    stage8color
  ];
  for (let i = 0;i < 8; i++) {
    const xByte = dpiXSettings[i] ?? 0;
    const yByte = dpiYSettings[i] ?? 0;
    const isDoubleFlag = (dpiXDoubleFlag & 1 << i) !== 0;
    const isTripleFlag = (dpiYDoubleFlag & 1 << i) !== 0;
    const dpiValue = convertBytesToDpi(xByte, yByte, isDoubleFlag, isTripleFlag);
    response.setDpiValue(i + 1, dpiValue);
  }
  for (let i = 0;i < 8; i++) {
    response.setRGB(i + 1, colors[i] ?? { r: 0, g: 0, b: 0 });
  }
  response.setActiveStages(bitmaskActiveStages);
  response.setCurrentStage(currentStageIndex);
  return response;
}
// ../ref/attack-shark-x11-driver/src/handles/handleResponseButtonMapping.ts
function handleResponseButtonMapping(buffer) {
  if (buffer.length !== 59 /* BUTTON_MAPPING */)
    throw new Error(`Invalid button mapping buffer size; expected ${59 /* BUTTON_MAPPING */} but received ${buffer.length}`);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const checksumByte = view.getUint16(57);
  let checksum = 0;
  for (let i = 3;i <= 56; i++) {
    checksum += view.getUint8(i);
  }
  if (checksum !== checksumByte)
    throw new Error(`Invalid button mapping response checksum; expected: ${checksumByte.toString(16).padStart(4, "0")}, ` + `but calculated: ${checksum.toString(16).padStart(4, "0")}`);
  const profileId = view.getUint8(2);
  const slot1 = new SlotButton(view.getUint8(3), view.getUint8(4), view.getUint8(5));
  const slot2 = new SlotButton(view.getUint8(6), view.getUint8(7), view.getUint8(8));
  const slot3 = new SlotButton(view.getUint8(9), view.getUint8(10), view.getUint8(11));
  const slot4 = new SlotButton(view.getUint8(12), view.getUint8(13), view.getUint8(14));
  const slot5 = new SlotButton(view.getUint8(15), view.getUint8(16), view.getUint8(17));
  const slot6 = new SlotButton(view.getUint8(24), view.getUint8(25), view.getUint8(26));
  const slot7 = new SlotButton(view.getUint8(21), view.getUint8(22), view.getUint8(23));
  const slot8 = new SlotButton(view.getUint8(18), view.getUint8(19), view.getUint8(20));
  const slot9 = new SlotButton(view.getUint8(27), view.getUint8(28), view.getUint8(29));
  const slot10 = new SlotButton(view.getUint8(30), view.getUint8(31), view.getUint8(32));
  const slot11 = new SlotButton(view.getUint8(33), view.getUint8(34), view.getUint8(35));
  const slot12 = new SlotButton(view.getUint8(36), view.getUint8(37), view.getUint8(38));
  const slot13 = new SlotButton(view.getUint8(39), view.getUint8(40), view.getUint8(41));
  const slot14 = new SlotButton(view.getUint8(42), view.getUint8(43), view.getUint8(44));
  const slot15 = new SlotButton(view.getUint8(45), view.getUint8(46), view.getUint8(47));
  const slot16 = new SlotButton(view.getUint8(48), view.getUint8(49), view.getUint8(50));
  const slot17 = new SlotButton(view.getUint8(54), view.getUint8(55), view.getUint8(56));
  const slot18 = new SlotButton(view.getUint8(51), view.getUint8(52), view.getUint8(53));
  return new ButtonMappingBuilder().setProfileId(profileId).setButton(1 /* Slot1 */, slot1).setButton(2 /* Slot2 */, slot2).setButton(3 /* Slot3 */, slot3).setButton(4 /* Slot4 */, slot4).setButton(5 /* Slot5 */, slot5).setButton(6 /* Slot6 */, slot6).setButton(7 /* Slot7 */, slot7).setButton(8 /* Slot8 */, slot8).setButton(9 /* Slot9 */, slot9).setButton(10 /* Slot10 */, slot10).setButton(11 /* Slot11 */, slot11).setButton(12 /* Slot12 */, slot12).setButton(13 /* Slot13 */, slot13).setButton(14 /* Slot14 */, slot14).setButton(15 /* Slot15 */, slot15).setButton(16 /* Slot16 */, slot16).setButton(17 /* Slot17 */, slot17).setButton(18 /* Slot18 */, slot18).updateChecksum();
}
// ../ref/attack-shark-x11-driver/src/handles/handleResponseLightingSettings.ts
function handleResponseLightingSettings(buffer) {
  if (buffer.length !== 15 /* LIGHTING_SETTINGS */)
    throw new Error(`Invalid lighting settings buffer size; expected ${15 /* LIGHTING_SETTINGS */} but received ${buffer.length}`);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const profileId = view.getUint8(2);
  const lightModeByte = view.getUint8(3);
  const deepSleepHTimeAndLedSpeedByte = view.getUint8(4);
  const deepSleepLTimeAndBrightnessLevelByte = view.getUint8(5);
  const redByte = view.getUint8(6);
  const greenByte = view.getUint8(7);
  const blueByte = view.getUint8(8);
  const sleepTimeByte = view.getUint8(9);
  const keyResponseByte = view.getUint8(10);
  const checksumByte = view.getUint16(11);
  const lightMode = lightModeByte >> 4;
  const iSleepH = (deepSleepHTimeAndLedSpeedByte & 240) >> 4;
  const ledSpeed = deepSleepHTimeAndLedSpeedByte & 15;
  const iSleepL = (deepSleepLTimeAndBrightnessLevelByte & 240) >> 4;
  const brightnessLevel = deepSleepLTimeAndBrightnessLevelByte & 15;
  const red = redByte;
  const green = greenByte;
  const blue = blueByte;
  let checksum = 0;
  for (let i = 3;i <= 10; i++) {
    checksum += view.getUint8(i);
  }
  if (checksum !== checksumByte)
    throw new Error(`Invalid lighting settings response checksum; expected: ${checksumByte.toString(16).padStart(4, "0")}, but calculated: ${checksum.toString(16).padStart(4, "0")}`);
  return new LightingSettingsBuilder({
    profileId,
    lightMode,
    ledSpeed,
    deepSleepTime: iSleepH << 4 | iSleepL,
    brightnessLevel,
    rgb: {
      r: red,
      g: green,
      b: blue
    },
    sleepTime: sleepTimeLut[sleepTimeByte - 1] ?? lightingSettingsDefaultOptions.sleepTime,
    keyResponse: keyResponseByte * 2
  }).calculateChecksum();
}
// ../ref/attack-shark-x11-driver/src/handles/handleResponsePollingRate.ts
var hexToRate = {
  8: 125 /* PowerSaving */,
  4: 250 /* Office */,
  2: 500 /* Gaming */,
  1: 1000 /* ESports */
};
function handleResponsePollingRate(buffer) {
  if (buffer.length !== 9 /* POLLING_RATE */)
    throw new ParamsError("buffer", `Invalid polling rate buffer size; expected ${9 /* POLLING_RATE */} but received ${buffer.length}`);
  const dataView = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const rateByte = dataView.getUint8(3);
  const rate = hexToRate[rateByte];
  if (rate === undefined)
    throw new Error(`The read polling rate value is not supported; value read: ${rateByte}`);
  return rate;
}
// ../ref/attack-shark-x11-driver/src/handles/hadleMacroResponse.ts
function handleMacroResponse(buffer) {
  if (buffer.length !== 131 /* MACRO */)
    throw new ParamsError("buffer", `Invalid macro buffer size; expected ${131 /* MACRO */} but received ${buffer.length}`);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const checksumByte = view.getUint16(129, true);
  let checksum = 0;
  for (let i = 3;i <= 128; i++) {
    checksum += view.getUint8(i);
  }
  if (checksum !== checksumByte)
    throw new ParamsError("buffer", `Invalid macro response checksum; expected: ${hex(checksumByte)}, ` + `but calculated: ${hex(checksum)}`);
  const macroId = view.getUint8(2);
  const macroType = view.getUint8(3);
  const macroGunRGB = {
    r: view.getUint8(4),
    g: view.getUint8(5),
    b: view.getUint8(6)
  };
  const loopTimes = view.getUint8(7);
  const macroName = buffer.subarray(8, 28);
  const actionsBuffer = buffer.subarray(29, 129);
  const actionsBufferView = new DataView(actionsBuffer.buffer, actionsBuffer.byteOffset, actionsBuffer.byteLength);
  const actions = [];
  for (let i = 0;i + 1 < actionsBuffer.length; i) {
    const delayAndAction = actionsBufferView.getUint8(i);
    const keyCode = actionsBufferView.getUint8(i + 1);
    const hasExtendedBytes = i + 3 < actionsBuffer.length;
    const extendedDelay = hasExtendedBytes ? actionsBufferView.getUint8(i + 2) : 0;
    const extendedFlag = hasExtendedBytes ? actionsBufferView.getUint8(i + 3) : 0;
    if (delayAndAction === 0 && keyCode === 0)
      break;
    let delay;
    let direction;
    if (delayAndAction & 128 /* Release */) {
      direction = 128 /* Release */;
      delay = (delayAndAction & 127) * 10;
    } else if (delayAndAction & 0 /* Pressed */) {
      direction = 0 /* Pressed */;
      delay = (delayAndAction & 127) * 10;
    } else {
      delay = delayAndAction * 10;
      direction = 0 /* Pressed */;
    }
    if (extendedFlag === EXTENDED_BYTE_FLAG) {
      delay += extendedDelay * 200;
      i += 2;
    }
    const button = keyboardKeypadPage[keyCode] ?? keyCode;
    actions.push(new MacroAction_default({ direction, button, delay }));
    i += 2;
  }
  const response = new MacroBuilder({
    id: macroId,
    loopTimes,
    actions,
    name: decodeFixedUtf8(macroName).value,
    type: macroType,
    macroGunRGB
  });
  response.build(64096 /* Wireless */);
  return response;
}
// ../ref/attack-shark-x11-driver/src/handles/handleProfileSettings.ts
function handleProfileSettings(buffer) {
  if (buffer.length !== 10 /* PROFILE_SETTING */)
    throw new ParamsError("buffer", `Invalid profile settings buffer size; expected ${10 /* PROFILE_SETTING */} but received ${buffer.length}`);
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const currentProfile = view.getUint8(2);
  const currentProfileChecksum = view.getUint8(3);
  const maxProfileCount = view.getUint8(4);
  const maxProfileCountChecksum = view.getUint8(5);
  const calculateCurrentProfileChecksum = ~currentProfile & 255;
  const calculateMaxProfileCountChecksum = ~maxProfileCount & 255;
  if (calculateCurrentProfileChecksum !== currentProfileChecksum)
    throw new ParamsError("buffer", `invalid current profile checksum; expected ${hex(calculateCurrentProfileChecksum)} but received ${hex(currentProfileChecksum)}`);
  if (calculateMaxProfileCountChecksum !== maxProfileCountChecksum)
    throw new ParamsError("buffer", `invalid max profile count checksum; expected ${hex(calculateMaxProfileCountChecksum)} but received ${hex(maxProfileCountChecksum)}`);
  return new ProfileSettingsBuilder().setCurrentProfile(currentProfile).setMaxProfileCount(maxProfileCount).updateChecksum();
}
// ../ref/attack-shark-x11-driver/src/utils/delay.ts
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
// ../ref/attack-shark-x11-driver/src/logger/consoleLogger.ts
function format(level, message, context) {
  const time = new Date().toISOString();
  return {
    time,
    level,
    message,
    context
  };
}

class ConsoleLogger {
  debug(message, context) {
    console.debug(format("debug", message, context));
  }
  info(message, context) {
    console.info(format("info", message, context));
  }
  warn(message, context) {
    console.warn(format("warn", message, context));
  }
  error(message, context) {
    console.error(format("error", message, context));
  }
}

// ../ref/attack-shark-x11-driver/src/logger/index.ts
var logger = new ConsoleLogger;
// ../ref/attack-shark-x11-driver/src/index.ts
var VID = 7511;

// entry.ts
if (!globalThis.Buffer)
  globalThis.Buffer = Buffer2;
if (!Uint8Array.prototype.toHex) {
  Uint8Array.prototype.toHex = function() {
    return Array.from(this, (b) => b.toString(16).padStart(2, "0")).join("");
  };
}
export {
  AttackSharkX11,
  BatteryStatus,
  Button,
  ButtonMapping,
  ButtonMappingBuilder,
  CommandConfirmation,
  CommandInProgressError,
  ConnectionMode,
  ConsoleLogger,
  ConsumerControlEventLength,
  ConsumerUsage,
  ControlTransferError,
  DPIChangeIndication,
  DeviceError,
  DeviceId,
  DpiBuilder,
  DriverClosedError,
  DriverError,
  EXTENDED_BYTE_FLAG,
  FirmwareAction,
  HidTransport,
  InterfaceError,
  KeyCode,
  LightMode,
  LightingSettingsBuilder,
  MAX_PROFILES,
  MacroAction_default as MacroAction,
  MacroActionDirection,
  MacroActionMouseCode,
  MacroBuilder,
  MacroPages,
  MacroType,
  MessageTypes,
  MessageTypesLength,
  Modifiers,
  ParamsError,
  PollingRateBuilder,
  Profile,
  ProfileSettingsBuilder,
  Rate,
  ReportId,
  ReportPacketLength,
  ReportReadLength,
  SendCommandError,
  SlotButton,
  TimeoutError,
  TransferError,
  TransportError,
  VID,
  buttonMappingToOffset,
  convertBytesToDpi,
  convertDpiToBytes,
  defaultSlots,
  delay,
  dpiBuilderDefaultOptions,
  findX11Devices,
  handleBatteryMessage,
  handleCommandConfirmation,
  handleMacroResponse,
  handleProfileChanged,
  handleProfileSettings,
  handleResponseButtonMapping,
  handleResponseDpi,
  handleResponseLightingSettings,
  handleResponsePollingRate,
  keyboardKeypadPage,
  lightingSettingsDefaultOptions,
  logger,
  sleepTimeLut
};
