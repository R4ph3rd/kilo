/* @ds-bundle: {"format": 4, "namespace": "Kilo", "components": [{"name": "Icon"}, {"name": "Button"}, {"name": "IconButton"}, {"name": "SegmentedControl"}, {"name": "Chip"}, {"name": "TextField"}, {"name": "SearchField"}, {"name": "Select"}, {"name": "QuantityStepper"}, {"name": "Toggle"}, {"name": "Checkbox"}, {"name": "Numpad"}, {"name": "Badge"}, {"name": "ReasonTag"}, {"name": "Banner"}, {"name": "Toast"}, {"name": "Dialog"}, {"name": "EmptyState"}, {"name": "SyncStatus"}, {"name": "TopBar"}, {"name": "SideNav"}, {"name": "CategoryTabs"}, {"name": "StepIndicator"}, {"name": "ProductTile"}, {"name": "TicketLine"}, {"name": "TicketPanel"}, {"name": "ScaleReadout"}, {"name": "TarePicker"}, {"name": "PaymentPanel"}, {"name": "DayClose"}, {"name": "ScanField"}, {"name": "ReceptionLine"}, {"name": "BinCard"}, {"name": "DataTable"}, {"name": "DlcBadge"}, {"name": "LotTrace"}, {"name": "StatCard"}, {"name": "PriceBreakdown"}, {"name": "PriceReviewCard"}, {"name": "ShelfLabel"}, {"name": "WeighingLabel"}, {"name": "RepackLabel"}, {"name": "PrintQueueItem"}]} */
(function(){
/* qrcode-generator 1.4.4, MIT, (c) 2009 Kazuhiko Arase */
var qrcode = (function(){ var module, exports, define;
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

return qrcode; })();
const ICONS = { "search": '<circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />', "scan": '<path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><path d="M8 7v10" /><path d="M12 7v10" /><path d="M17 7v10" />', "scale": '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />', "plus": '<path d="M5 12h14" /><path d="M12 5v14" />', "minus": '<path d="M5 12h14" />', "x": '<path d="M18 6 6 18" /><path d="m6 6 12 12" />', "check": '<path d="M20 6 9 17l-5-5" />', "trash": '<path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><line x1="10" x2="10" y1="11" y2="17" /><line x1="14" x2="14" y1="11" y2="17" />', "printer": '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" /><rect x="6" y="14" width="12" height="8" rx="1" />', "cash": '<rect width="20" height="12" x="2" y="6" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" />', "card": '<rect width="20" height="14" x="2" y="5" rx="2" /><line x1="2" x2="22" y1="10" y2="10" />', "pause": '<rect x="14" y="4" width="4" height="16" rx="1" /><rect x="6" y="4" width="4" height="16" rx="1" />', "return": '<path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />', "percent": '<line x1="19" x2="5" y1="5" y2="19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" />', "alert": '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" /><path d="M12 9v4" /><path d="M12 17h.01" />', "info": '<circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />', "offline": '<path d="m2 2 20 20" /><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193" /><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07" />', "cloud": '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />', "sync": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" /><path d="M8 16H3v5" />', "pin": '<path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />', "sparkles": '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" /><path d="M20 3v4" /><path d="M22 5h-4" /><path d="M4 17v2" /><path d="M5 18H3" />', "trend": '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" />', "clock": '<circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />', "box": '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z" /><path d="M12 22V12" /><path d="m3.3 7 7.703 4.734a2 2 0 0 0 1.994 0L20.7 7" /><path d="m7.5 4.27 9 5.15" />', "truck": '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /><path d="M15 18H9" /><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /><circle cx="17" cy="18" r="2" /><circle cx="7" cy="18" r="2" />', "tag": '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />', "list": '<path d="M3 12h.01" /><path d="M3 18h.01" /><path d="M3 6h.01" /><path d="M8 12h13" /><path d="M8 18h13" /><path d="M8 6h13" />', "grid": '<rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" />', "chart": '<path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" />', "settings": '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" />', "chevron-right": '<path d="m9 18 6-6-6-6" />', "chevron-down": '<path d="m6 9 6 6 6-6" />', "arrow-left": '<path d="m12 19-7-7 7-7" /><path d="M19 12H5" />', "delete": '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z" /><path d="m12 9 6 6" /><path d="m18 9-6 6" />', "leaf": '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />', "user": '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" />', "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" x2="12" y1="15" y2="3" />', "qr": '<rect width="5" height="5" x="3" y="3" rx="1" /><rect width="5" height="5" x="16" y="3" rx="1" /><rect width="5" height="5" x="3" y="16" rx="1" /><path d="M21 16h-3a2 2 0 0 0-2 2v3" /><path d="M21 21v.01" /><path d="M12 7v3a2 2 0 0 1-2 2H7" /><path d="M3 12h.01" /><path d="M12 3h.01" /><path d="M12 16v.01" /><path d="M16 12h1" /><path d="M21 12v.01" /><path d="M12 21v-1" />', "lock": '<rect width="18" height="11" x="3" y="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />' };
const { useState, useRef, useId } = React;
const cx = (...a) => a.filter(Boolean).join(" ");
const eur = (n) => Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/ /g, " ") + " €";
function Icon({ name, size = 20, label }) {
  return /* @__PURE__ */ React.createElement("svg", { className: "kl-icon", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", role: label ? "img" : void 0, "aria-label": label, "aria-hidden": label ? void 0 : true, dangerouslySetInnerHTML: { __html: ICONS[name] || "" } });
}
function Button({ variant = "primary", size = "md", icon, block, children, className, ...p }) {
  return /* @__PURE__ */ React.createElement("button", { type: "button", className: cx("kl-btn", "kl-btn--" + variant, "kl-btn--" + size, block && "kl-block", className), ...p }, icon && /* @__PURE__ */ React.createElement(Icon, { name: icon, size: size === "xl" ? 26 : 20 }), /* @__PURE__ */ React.createElement("span", null, children));
}
function IconButton({ icon, label, variant = "ghost", ...p }) {
  return /* @__PURE__ */ React.createElement("button", { type: "button", className: cx("kl-iconbtn", "kl-btn--" + variant), "aria-label": label, title: label, ...p }, /* @__PURE__ */ React.createElement(Icon, { name: icon, size: 22 }));
}
function SegmentedControl({ options, value, defaultValue, onChange, label, block }) {
  const [v, setV] = useState(defaultValue ?? options[0].value);
  const cur = value ?? v;
  return /* @__PURE__ */ React.createElement("div", { className: cx("kl-seg", block && "kl-block"), role: "group", "aria-label": label }, options.map((o) => /* @__PURE__ */ React.createElement("button", { type: "button", key: o.value, "aria-pressed": cur === o.value, onClick: () => {
    setV(o.value);
    onChange && onChange(o.value);
  } }, o.icon && /* @__PURE__ */ React.createElement(Icon, { name: o.icon }), o.label)));
}
function Chip({ selected, defaultSelected = false, count, onChange, children }) {
  const [s, setS] = useState(defaultSelected);
  const on = selected ?? s;
  return /* @__PURE__ */ React.createElement("button", { type: "button", className: "kl-chip", "aria-pressed": on, onClick: () => {
    setS(!on);
    onChange && onChange(!on);
  } }, on && /* @__PURE__ */ React.createElement(Icon, { name: "check", size: 16 }), children, count != null && /* @__PURE__ */ React.createElement("span", { className: "kl-chip__n" }, count));
}
function TextField({ label, suffix, hint, error, required, id, ...p }) {
  const auto = useId();
  const i = id || auto;
  return /* @__PURE__ */ React.createElement("div", { className: cx("kl-field", error && "is-error") }, /* @__PURE__ */ React.createElement("label", { htmlFor: i }, label, required && /* @__PURE__ */ React.createElement("span", { className: "kl-req" }, " obligatoire")), /* @__PURE__ */ React.createElement("div", { className: "kl-input" }, /* @__PURE__ */ React.createElement("input", { id: i, "aria-invalid": !!error, "aria-describedby": i + "h", ...p }), suffix && /* @__PURE__ */ React.createElement("span", null, suffix)), (error || hint) && /* @__PURE__ */ React.createElement("p", { id: i + "h", className: "kl-field__hint" }, error && /* @__PURE__ */ React.createElement(Icon, { name: "alert", size: 16 }), error || hint));
}
function SearchField({ placeholder = "Rechercher un produit", ...p }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-search" }, /* @__PURE__ */ React.createElement(Icon, { name: "search" }), /* @__PURE__ */ React.createElement("input", { type: "search", "aria-label": placeholder, placeholder, ...p }));
}
function Select({ label, options, hint, id, ...p }) {
  const auto = useId();
  const i = id || auto;
  return /* @__PURE__ */ React.createElement("div", { className: "kl-field" }, /* @__PURE__ */ React.createElement("label", { htmlFor: i }, label), /* @__PURE__ */ React.createElement("div", { className: "kl-input" }, /* @__PURE__ */ React.createElement("select", { id: i, ...p }, options.map((o) => /* @__PURE__ */ React.createElement("option", { key: o }, o))), /* @__PURE__ */ React.createElement(Icon, { name: "chevron-down" })), hint && /* @__PURE__ */ React.createElement("p", { className: "kl-field__hint" }, hint));
}
function QuantityStepper({ value, defaultValue = 1, min = 0, max = 999, onChange, label = "Quantité" }) {
  const [v, setV] = useState(defaultValue);
  const cur = value ?? v;
  const set = (n) => {
    n = Math.min(max, Math.max(min, n));
    setV(n);
    onChange && onChange(n);
  };
  return /* @__PURE__ */ React.createElement("div", { className: "kl-qty", role: "group", "aria-label": label }, /* @__PURE__ */ React.createElement(IconButton, { icon: "minus", label: "Diminuer", onClick: () => set(cur - 1), disabled: cur <= min }), /* @__PURE__ */ React.createElement("output", null, cur), /* @__PURE__ */ React.createElement(IconButton, { icon: "plus", label: "Augmenter", onClick: () => set(cur + 1), disabled: cur >= max }));
}
function Toggle({ label, checked, defaultChecked = false, onChange, disabled }) {
  const [v, setV] = useState(defaultChecked);
  const on = checked ?? v;
  return /* @__PURE__ */ React.createElement("button", { type: "button", role: "switch", "aria-checked": on, disabled, className: "kl-toggle", onClick: () => {
    setV(!on);
    onChange && onChange(!on);
  } }, /* @__PURE__ */ React.createElement("span", { className: "kl-toggle__track" }, /* @__PURE__ */ React.createElement("span", null)), label);
}
function Checkbox({ label, ...p }) {
  return /* @__PURE__ */ React.createElement("label", { className: "kl-check" }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", ...p }), /* @__PURE__ */ React.createElement("span", { className: "kl-check__box" }, /* @__PURE__ */ React.createElement(Icon, { name: "check", size: 18 })), label);
}
function Numpad({ value, defaultValue = "", onChange, unit = "€", label = "Montant", decimals = 2 }) {
  const [v, setV] = useState(defaultValue);
  const cur = value ?? v;
  const set = (n) => {
    setV(n);
    onChange && onChange(n);
  };
  const press = (k) => {
    if (k === "del") return set(cur.slice(0, -1));
    if (k === "," && cur.includes(",")) return;
    if (cur.includes(",") && cur.split(",")[1].length >= decimals) return;
    set(k === "," && !cur ? "0," : cur + k);
  };
  return /* @__PURE__ */ React.createElement("div", { className: "kl-pad" }, /* @__PURE__ */ React.createElement("output", { className: "kl-pad__out", "aria-label": label }, /* @__PURE__ */ React.createElement("small", null, label), /* @__PURE__ */ React.createElement("b", null, cur || "0", " ", unit)), /* @__PURE__ */ React.createElement("div", { className: "kl-pad__keys" }, ["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "del"].map((k) => /* @__PURE__ */ React.createElement("button", { type: "button", key: k, onClick: () => press(k), "aria-label": k === "del" ? "Effacer" : k }, k === "del" ? /* @__PURE__ */ React.createElement(Icon, { name: "delete", size: 24 }) : k))));
}
function Badge({ tone = "neutral", icon, children }) {
  return /* @__PURE__ */ React.createElement("span", { className: "kl-badge kl-tone-" + tone }, icon && /* @__PURE__ */ React.createElement(Icon, { name: icon, size: 14 }), children);
}
const REASONS = { top: ["blush", "trend", "Top ventes"], new: ["leaf", "sparkles", "Nouvel arrivage"], expiring: ["citrus", "clock", "À écouler"] };
function ReasonTag({ reason }) {
  const [t, i, l] = REASONS[reason];
  return /* @__PURE__ */ React.createElement(Badge, { tone: t, icon: i }, l);
}
const BANNER_ICON = { info: "info", success: "check", warning: "alert", danger: "alert" };
function Banner({ tone = "info", title, children, action }) {
  const t = { info: "info", success: "leaf", warning: "amber", danger: "danger" }[tone];
  return /* @__PURE__ */ React.createElement("div", { className: "kl-banner kl-tone-" + t, role: tone === "danger" ? "alert" : "status" }, /* @__PURE__ */ React.createElement(Icon, { name: BANNER_ICON[tone], size: 22 }), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("strong", null, title), children && /* @__PURE__ */ React.createElement("p", null, children)), action);
}
function Toast({ children, actionLabel, onAction, icon = "check" }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-toast", role: "status" }, /* @__PURE__ */ React.createElement(Icon, { name: icon }), /* @__PURE__ */ React.createElement("span", null, children), actionLabel && /* @__PURE__ */ React.createElement("button", { type: "button", onClick: onAction }, actionLabel));
}
function Dialog({ title, children, confirmLabel, cancelLabel = "Annuler", danger, onConfirm, onCancel, inline }) {
  const id = useId();
  const box = /* @__PURE__ */ React.createElement("div", { className: "kl-dialog", role: "dialog", "aria-modal": !inline, "aria-labelledby": id }, /* @__PURE__ */ React.createElement("h2", { id, className: "title" }, title), /* @__PURE__ */ React.createElement("div", { className: "kl-dialog__body" }, children), /* @__PURE__ */ React.createElement("div", { className: "kl-dialog__actions" }, /* @__PURE__ */ React.createElement(Button, { variant: "secondary", size: "lg", onClick: onCancel }, cancelLabel), /* @__PURE__ */ React.createElement(Button, { variant: danger ? "danger" : "primary", size: "lg", onClick: onConfirm }, confirmLabel)));
  return inline ? box : /* @__PURE__ */ React.createElement("div", { className: "kl-scrim" }, box);
}
function EmptyState({ icon = "box", title, children, action }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-empty" }, /* @__PURE__ */ React.createElement("span", { className: "kl-empty__disc" }, /* @__PURE__ */ React.createElement(Icon, { name: icon, size: 32 })), /* @__PURE__ */ React.createElement("h3", { className: "heading" }, title), /* @__PURE__ */ React.createElement("p", null, children), action);
}
function SyncStatus({ state = "synced", pending = 0 }) {
  const m = { synced: ["cloud", "Synchronisé", "leaf"], syncing: ["sync", "Synchronisation…", "info"], offline: ["offline", `Hors ligne · ${pending} en attente`, "amber"] }[state];
  return /* @__PURE__ */ React.createElement("span", { className: "kl-sync kl-tone-" + m[2], role: "status" }, /* @__PURE__ */ React.createElement(Icon, { name: m[0], size: 18 }), m[1]);
}
function TopBar({ title, store, user, sync = "synced", pending, children }) {
  return /* @__PURE__ */ React.createElement("header", { className: "kl-topbar" }, /* @__PURE__ */ React.createElement("b", { className: "heading" }, title), store && /* @__PURE__ */ React.createElement("span", { className: "caption" }, store), /* @__PURE__ */ React.createElement("div", { className: "kl-topbar__mid" }, children), /* @__PURE__ */ React.createElement(SyncStatus, { state: sync, pending }), user && /* @__PURE__ */ React.createElement("span", { className: "kl-user" }, /* @__PURE__ */ React.createElement(Icon, { name: "user" }), user));
}
const NAV = [{ id: "sale", label: "Caisse", icon: "grid" }, { id: "receive", label: "Réception", icon: "truck" }, { id: "stock", label: "Stock", icon: "box" }, { id: "prices", label: "Prix", icon: "tag" }, { id: "print", label: "Étiquettes", icon: "printer" }, { id: "trace", label: "Registre", icon: "list" }, { id: "settings", label: "Réglages", icon: "settings" }];
function SideNav({ items = NAV, active = "sale", badges = {}, onSelect }) {
  const [a, setA] = useState(active);
  return /* @__PURE__ */ React.createElement("nav", { className: "kl-nav", "aria-label": "Navigation principale" }, items.map((i) => /* @__PURE__ */ React.createElement("button", { type: "button", key: i.id, "aria-current": a === i.id ? "page" : void 0, onClick: () => {
    setA(i.id);
    onSelect && onSelect(i.id);
  } }, /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement(Icon, { name: i.icon, size: 24 }), badges[i.id] ? /* @__PURE__ */ React.createElement("em", null, badges[i.id]) : null), i.label)));
}
function CategoryTabs({ categories, active, onSelect }) {
  const [a, setA] = useState(active ?? categories[0]);
  return /* @__PURE__ */ React.createElement("div", { className: "kl-tabs", role: "tablist" }, categories.map((c) => /* @__PURE__ */ React.createElement("button", { type: "button", role: "tab", key: c, "aria-selected": a === c, onClick: () => {
    setA(c);
    onSelect && onSelect(c);
  } }, c)));
}
function StepIndicator({ steps, current = 0 }) {
  return /* @__PURE__ */ React.createElement("ol", { className: "kl-steps" }, steps.map((s, i) => /* @__PURE__ */ React.createElement("li", { key: s, className: i < current ? "is-done" : i === current ? "is-current" : "", "aria-current": i === current ? "step" : void 0 }, /* @__PURE__ */ React.createElement("span", null, i < current ? /* @__PURE__ */ React.createElement(Icon, { name: "check", size: 16 }) : i + 1), s)));
}
function ProductTile({ name, price, unit = "kg", category = "bulk", image, reason, stock = "ok", pinned, selected, onAdd }) {
  return /* @__PURE__ */ React.createElement("button", { type: "button", className: cx("kl-tile", "kl-cat-" + category, stock === "out" && "is-out", selected && "is-selected"), "aria-pressed": selected, onClick: onAdd }, /* @__PURE__ */ React.createElement("span", { className: "kl-tile__art" }, image ? /* @__PURE__ */ React.createElement("img", { src: image, alt: "" }) : /* @__PURE__ */ React.createElement("i", { "aria-hidden": "true" }, name[0]), /* @__PURE__ */ React.createElement("span", { className: "kl-tile__tags" }, stock === "out" ? /* @__PURE__ */ React.createElement(Badge, { tone: "danger" }, "Rupture") : reason && /* @__PURE__ */ React.createElement(ReasonTag, { reason })), stock === "low" && /* @__PURE__ */ React.createElement("span", { className: "kl-tile__low" }, /* @__PURE__ */ React.createElement(Icon, { name: "alert", size: 14 }), "Stock bas"), pinned && /* @__PURE__ */ React.createElement("span", { className: "kl-tile__pin" }, /* @__PURE__ */ React.createElement(Icon, { name: "pin", size: 16, label: "Épinglé" }))), /* @__PURE__ */ React.createElement("span", { className: "kl-tile__name" }, name), /* @__PURE__ */ React.createElement("span", { className: "kl-tile__foot" }, /* @__PURE__ */ React.createElement("b", null, eur(price)), /* @__PURE__ */ React.createElement("small", null, "/", unit)));
}
function TicketLine({ name, detail, total, voided, onRemove }) {
  return /* @__PURE__ */ React.createElement("div", { className: cx("kl-line", voided && "is-void") }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, name), /* @__PURE__ */ React.createElement("small", null, detail)), /* @__PURE__ */ React.createElement("output", null, eur(total)), voided ? /* @__PURE__ */ React.createElement(Badge, null, "Annulée") : /* @__PURE__ */ React.createElement(IconButton, { icon: "trash", label: "Annuler la ligne " + name, onClick: onRemove }));
}
function TicketPanel({ number, lines = [], discount = 0, onPay, onHold, onDiscount, onRemove }) {
  const total = lines.filter((l) => !l.voided).reduce((s, l) => s + Math.round(l.total * 100), 0) / 100 - discount;
  return /* @__PURE__ */ React.createElement("aside", { className: "kl-ticket", "aria-label": "Ticket en cours" }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("b", { className: "heading" }, "Ticket ", number), /* @__PURE__ */ React.createElement("span", { className: "caption" }, lines.filter((l) => !l.voided).length, " lignes")), /* @__PURE__ */ React.createElement("div", { className: "kl-ticket__lines" }, lines.length ? lines.map((l, i) => /* @__PURE__ */ React.createElement(TicketLine, { key: i, ...l, onRemove: () => onRemove && onRemove(i) })) : /* @__PURE__ */ React.createElement(EmptyState, { icon: "scan", title: "Ticket vide" }, "Scannez un article ou touchez une tuile.")), /* @__PURE__ */ React.createElement("footer", null, discount > 0 && /* @__PURE__ */ React.createElement("div", { className: "kl-ticket__row" }, /* @__PURE__ */ React.createElement("span", null, "Remise"), /* @__PURE__ */ React.createElement("span", null, "−", eur(discount))), /* @__PURE__ */ React.createElement("div", { className: "kl-ticket__total" }, /* @__PURE__ */ React.createElement("span", { className: "heading" }, "Total"), /* @__PURE__ */ React.createElement("output", { className: "display-lg" }, eur(total))), /* @__PURE__ */ React.createElement("div", { className: "kl-ticket__aux" }, /* @__PURE__ */ React.createElement(Button, { variant: "secondary", icon: "pause", onClick: onHold, disabled: !lines.length }, "En attente"), /* @__PURE__ */ React.createElement(Button, { variant: "secondary", icon: "percent", onClick: onDiscount, disabled: !lines.length }, "Remise")), /* @__PURE__ */ React.createElement(Button, { variant: "pay", size: "xl", block: true, onClick: onPay, disabled: !lines.length }, "Encaisser ", eur(total))));
}
function ScaleReadout({ product, weight, tare, pricePerKg, total, stable = true, onAdd }) {
  return /* @__PURE__ */ React.createElement("section", { className: "kl-scale", "aria-label": "Balance" }, /* @__PURE__ */ React.createElement("div", { className: "kl-scale__head" }, /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement(Icon, { name: "scale" }), product), /* @__PURE__ */ React.createElement(Badge, { tone: stable ? "leaf" : "amber" }, stable ? "Poids stable" : "En cours de pesée")), /* @__PURE__ */ React.createElement("output", { className: "display-xl" }, weight, /* @__PURE__ */ React.createElement("small", null, " kg")), /* @__PURE__ */ React.createElement("dl", null, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Tare"), /* @__PURE__ */ React.createElement("dd", null, tare ?? "0,000", " kg")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Prix au kilo"), /* @__PURE__ */ React.createElement("dd", null, eur(pricePerKg))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "À payer"), /* @__PURE__ */ React.createElement("dd", null, stable ? eur(total) : "—"))), /* @__PURE__ */ React.createElement(Button, { variant: "pay", size: "lg", block: true, disabled: !stable, onClick: onAdd }, "Ajouter au ticket"));
}
function TarePicker({ containers, value, onChange }) {
  const [v, setV] = useState(value ?? containers[0].id);
  return /* @__PURE__ */ React.createElement("div", { className: "kl-tare", role: "radiogroup", "aria-label": "Contenant" }, containers.map((c) => /* @__PURE__ */ React.createElement("button", { type: "button", role: "radio", "aria-checked": v === c.id, key: c.id, onClick: () => {
    setV(c.id);
    onChange && onChange(c.id);
  } }, /* @__PURE__ */ React.createElement("b", null, c.label), /* @__PURE__ */ React.createElement("small", null, c.tare))));
}
function PaymentPanel({ total, onValidate, defaultMethod = "cash", defaultReceived = "" }) {
  const [m, setM] = useState(defaultMethod);
  const [r, setR] = useState(defaultReceived);
  const rec = Math.round(parseFloat((r || "0").replace(",", ".")) * 100), tot = Math.round(total * 100);
  const short = tot - rec;
  return /* @__PURE__ */ React.createElement("section", { className: "kl-pay" }, /* @__PURE__ */ React.createElement("div", { className: "kl-pay__due" }, /* @__PURE__ */ React.createElement("span", { className: "heading" }, "À encaisser"), /* @__PURE__ */ React.createElement("output", { className: "display-lg" }, eur(total))), /* @__PURE__ */ React.createElement(SegmentedControl, { block: true, label: "Mode de paiement", value: m, onChange: setM, options: [{ value: "cash", label: "Espèces", icon: "cash" }, { value: "card", label: "Carte", icon: "card" }] }), m === "cash" ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "kl-pay__quick" }, [total, 20, 50].map((a, i) => /* @__PURE__ */ React.createElement(Button, { key: i, variant: "secondary", size: "lg", onClick: () => setR(a.toFixed(2).replace(".", ",")) }, i ? eur(a) : "Compte juste"))), /* @__PURE__ */ React.createElement(Numpad, { label: "Reçu", value: r, onChange: setR }), /* @__PURE__ */ React.createElement("div", { className: cx("kl-pay__change", short > 0 && "is-short") }, /* @__PURE__ */ React.createElement("span", null, short > 0 ? "Reste à payer" : "À rendre"), /* @__PURE__ */ React.createElement("output", { className: "title" }, eur(Math.abs(short) / 100)))) : /* @__PURE__ */ React.createElement(Banner, { tone: "info", title: `Saisissez ${eur(total)} sur le TPE` }, "Validez ici après l’accord affiché par le terminal."), /* @__PURE__ */ React.createElement(Button, { variant: "pay", size: "xl", block: true, disabled: m === "cash" && short > 0, onClick: () => onValidate && onValidate(m) }, m === "card" ? "Paiement accepté" : "Valider le ticket"));
}
function DayClose({ date, sales, lines, expected, counted, onClose }) {
  const gap = Math.round((counted - expected) * 100) / 100;
  return /* @__PURE__ */ React.createElement("section", { className: "kl-card" }, /* @__PURE__ */ React.createElement("h3", { className: "heading" }, "Clôture journalière (Z) · ", date), /* @__PURE__ */ React.createElement("dl", { className: "kl-kv" }, lines.map(([k, v]) => /* @__PURE__ */ React.createElement("div", { key: k }, /* @__PURE__ */ React.createElement("dt", null, k), /* @__PURE__ */ React.createElement("dd", null, eur(v)))), /* @__PURE__ */ React.createElement("div", { className: "is-total" }, /* @__PURE__ */ React.createElement("dt", null, sales, " tickets"), /* @__PURE__ */ React.createElement("dd", null, eur(lines.reduce((s, l) => s + l[1], 0))))), /* @__PURE__ */ React.createElement("dl", { className: "kl-kv" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Espèces attendues"), /* @__PURE__ */ React.createElement("dd", null, eur(expected))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Espèces comptées"), /* @__PURE__ */ React.createElement("dd", null, eur(counted)))), /* @__PURE__ */ React.createElement(Banner, { tone: gap === 0 ? "success" : "warning", title: gap === 0 ? "Aucun écart de caisse" : `Écart de caisse : ${eur(gap)}` }), /* @__PURE__ */ React.createElement(Button, { size: "lg", block: true, icon: "lock", onClick: onClose }, "Clôturer la journée"));
}
function ScanField({ state = "idle", code, message, onScan }) {
  const m = { idle: ["Scannez le code du colis", "EAN-13, GS1-128, DataMatrix, QR ou code fournisseur"], matched: ["Produit reconnu", message], unknown: ["Code inconnu", message || "Associez-le à un produit ou créez une fiche."] }[state];
  return /* @__PURE__ */ React.createElement("div", { className: "kl-scan is-" + state }, /* @__PURE__ */ React.createElement(Icon, { name: state === "matched" ? "check" : state === "unknown" ? "alert" : "scan", size: 32 }), /* @__PURE__ */ React.createElement("div", { "aria-live": "polite" }, /* @__PURE__ */ React.createElement("b", null, m[0]), /* @__PURE__ */ React.createElement("small", null, m[1])), /* @__PURE__ */ React.createElement("input", { "aria-label": "Code scanné", defaultValue: code, placeholder: "Saisie manuelle", onKeyDown: (e) => e.key === "Enter" && onScan && onScan(e.currentTarget.value) }));
}
const MATCH = { alias: ["leaf", "Code connu"], gtin: ["info", "Nouveau fournisseur"], off: ["lilac", "Open Food Facts"], new: ["amber", "À créer"] };
function ReceptionLine({ product, packaging, match = "alias", packs = 1, lot, dlc, origin, price, prefilled = [], errors = {}, onConfirm }) {
  const tag = (k) => prefilled.includes(k) ? "Lu dans le code" : void 0;
  return /* @__PURE__ */ React.createElement("article", { className: "kl-card kl-recline" }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", { className: "heading" }, product), /* @__PURE__ */ React.createElement("small", { className: "caption" }, packaging)), /* @__PURE__ */ React.createElement(Badge, { tone: MATCH[match][0] }, MATCH[match][1])), /* @__PURE__ */ React.createElement("div", { className: "kl-recline__grid" }, /* @__PURE__ */ React.createElement("div", { className: "kl-field" }, /* @__PURE__ */ React.createElement("span", { className: "kl-field__label" }, "Colis"), /* @__PURE__ */ React.createElement(QuantityStepper, { defaultValue: packs, min: 1, label: "Nombre de colis" })), /* @__PURE__ */ React.createElement(TextField, { label: "N° de lot", defaultValue: lot, hint: tag("lot"), error: errors.lot }), /* @__PURE__ */ React.createElement(TextField, { label: "DLC / DDM", defaultValue: dlc, placeholder: "JJ/MM/AAAA", hint: tag("dlc"), error: errors.dlc }), /* @__PURE__ */ React.createElement(TextField, { label: "Origine", defaultValue: origin }), /* @__PURE__ */ React.createElement(TextField, { label: "Prix du colis HT", suffix: "€", inputMode: "decimal", defaultValue: price })), /* @__PURE__ */ React.createElement("footer", null, /* @__PURE__ */ React.createElement(Button, { variant: "pay", icon: "check", onClick: onConfirm }, "Confirmer la ligne")));
}
function BinCard({ code, product, lot, dlc, filledAt, remaining, capacity, onRefill }) {
  const pct = Math.max(0, Math.min(100, remaining / capacity * 100));
  return /* @__PURE__ */ React.createElement("article", { className: "kl-card kl-bin" }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("span", { className: "kl-bin__code" }, /* @__PURE__ */ React.createElement(Icon, { name: "qr" }), code), pct < 20 && /* @__PURE__ */ React.createElement(Badge, { tone: "amber", icon: "alert" }, "Stock bas")), /* @__PURE__ */ React.createElement("b", { className: "heading" }, product), /* @__PURE__ */ React.createElement("small", { className: "caption" }, "Lot ", lot, " · DDM ", dlc, " · rempli le ", filledAt), /* @__PURE__ */ React.createElement("div", { className: "kl-meter", role: "meter", "aria-valuenow": remaining, "aria-valuemin": 0, "aria-valuemax": capacity, "aria-label": "Quantité restante" }, /* @__PURE__ */ React.createElement("span", { style: { width: pct + "%" } })), /* @__PURE__ */ React.createElement("div", { className: "kl-bin__foot" }, /* @__PURE__ */ React.createElement("span", { className: "body-lg" }, String(remaining).replace(".", ","), " / ", capacity, " kg"), /* @__PURE__ */ React.createElement(Button, { variant: "secondary", icon: "scan", onClick: onRefill }, "Remplir")));
}
function DataTable({ columns, rows, caption, onRow }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-table" }, /* @__PURE__ */ React.createElement("table", null, caption && /* @__PURE__ */ React.createElement("caption", null, caption), /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, columns.map((c) => /* @__PURE__ */ React.createElement("th", { key: c.key, scope: "col", className: c.num ? "is-num" : "" }, c.label)))), /* @__PURE__ */ React.createElement("tbody", null, rows.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i, onClick: onRow && (() => onRow(r)) }, columns.map((c) => /* @__PURE__ */ React.createElement("td", { key: c.key, className: c.num ? "is-num" : "" }, r[c.key])))))));
}
function DlcBadge({ days, date, threshold = 3 }) {
  if (days < 0) return /* @__PURE__ */ React.createElement(Badge, { tone: "danger", icon: "alert" }, "Dépassée · ", date);
  if (days <= threshold) return /* @__PURE__ */ React.createElement(Badge, { tone: "citrus", icon: "clock" }, "J-", days, " · ", date);
  return /* @__PURE__ */ React.createElement(Badge, null, date);
}
function LotTrace({ lot, product, supplier, received, events, onExport }) {
  return /* @__PURE__ */ React.createElement("section", { className: "kl-card" }, /* @__PURE__ */ React.createElement("header", { className: "kl-trace__head" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h3", { className: "heading" }, "Lot ", lot), /* @__PURE__ */ React.createElement("span", { className: "caption" }, product, " · ", supplier, " · reçu le ", received)), /* @__PURE__ */ React.createElement(Button, { variant: "secondary", icon: "download", onClick: onExport }, "Exporter")), /* @__PURE__ */ React.createElement("ol", { className: "kl-trace" }, events.map((e, i) => /* @__PURE__ */ React.createElement("li", { key: i, className: "is-" + e.type }, /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement(Icon, { name: { reception: "truck", fill: "box", sale: "tag", loss: "trash" }[e.type], size: 16 })), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, e.label), /* @__PURE__ */ React.createElement("small", null, e.when)), /* @__PURE__ */ React.createElement("output", null, e.qty)))));
}
function StatCard({ label, value, detail, tone = "neutral" }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-stat kl-tone-" + tone }, /* @__PURE__ */ React.createElement("span", null, label), /* @__PURE__ */ React.createElement("output", { className: "display-lg" }, value), detail && /* @__PURE__ */ React.createElement("small", null, detail));
}
function PriceBreakdown({ rows, rounded, unit = "kg", realMargin, targetMargin, floorPrice }) {
  const refused = floorPrice != null && rounded < floorPrice;
  return /* @__PURE__ */ React.createElement("section", { className: "kl-card" }, /* @__PURE__ */ React.createElement("h3", { className: "heading" }, "Calcul du prix"), /* @__PURE__ */ React.createElement("dl", { className: "kl-kv" }, rows.map(([k, v]) => /* @__PURE__ */ React.createElement("div", { key: k }, /* @__PURE__ */ React.createElement("dt", null, k), /* @__PURE__ */ React.createElement("dd", null, v)))), /* @__PURE__ */ React.createElement("div", { className: "kl-price__result" }, /* @__PURE__ */ React.createElement("span", null, "Prix arrondi TTC"), /* @__PURE__ */ React.createElement("output", { className: "display-lg" }, eur(rounded), /* @__PURE__ */ React.createElement("small", null, "/", unit))), refused ? /* @__PURE__ */ React.createElement(Banner, { tone: "danger", title: "Prix sous la marge plancher" }, "Prix minimal : ", eur(floorPrice), "/", unit) : /* @__PURE__ */ React.createElement(Banner, { tone: "success", title: `Marque réelle ${realMargin}` }, "Cible ", targetMargin));
}
function PriceReviewCard({ product, cause, oldPrice, newPrice, unit = "kg", costChange, onAccept, onAdjust, onIgnore }) {
  return /* @__PURE__ */ React.createElement("article", { className: "kl-card kl-review" }, /* @__PURE__ */ React.createElement("header", null, /* @__PURE__ */ React.createElement("b", { className: "heading" }, product), /* @__PURE__ */ React.createElement(Badge, { tone: "amber" }, "Coût ", costChange)), /* @__PURE__ */ React.createElement("p", { className: "caption" }, cause), /* @__PURE__ */ React.createElement("div", { className: "kl-review__prices" }, /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement("small", null, "Actuel"), /* @__PURE__ */ React.createElement("s", null, eur(oldPrice))), /* @__PURE__ */ React.createElement(Icon, { name: "chevron-right" }), /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement("small", null, "Proposé"), /* @__PURE__ */ React.createElement("b", { className: "title" }, eur(newPrice), "/", unit))), /* @__PURE__ */ React.createElement("footer", null, /* @__PURE__ */ React.createElement(Button, { icon: "check", onClick: onAccept }, "Accepter"), /* @__PURE__ */ React.createElement(Button, { variant: "secondary", onClick: onAdjust }, "Ajuster"), /* @__PURE__ */ React.createElement(Button, { variant: "ghost", onClick: onIgnore }, "Ignorer")));
}
const EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_P = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
function ean13(d12) {
  const d = d12.slice(0, 12).split("").map(Number);
  d.push((10 - d.reduce((s, n, i) => s + n * (i % 2 ? 3 : 1), 0) % 10) % 10);
  const R = EAN_L.map((c) => c.replace(/./g, (b) => b === "1" ? "0" : "1"));
  const G = R.map((c) => c.split("").reverse().join(""));
  let bits = "101";
  for (let i = 1; i <= 6; i++) bits += (EAN_P[d[0]][i - 1] === "L" ? EAN_L : G)[d[i]];
  bits += "01010";
  for (let i = 7; i <= 12; i++) bits += R[d[i]];
  return { bits: bits + "101", text: d.join("") };
}
function Barcode({ digits }) {
  const { bits, text } = ean13(digits);
  return /* @__PURE__ */ React.createElement("span", { className: "kl-barcode" }, /* @__PURE__ */ React.createElement("svg", { viewBox: "-11 0 117 40", preserveAspectRatio: "none", role: "img", "aria-label": "Code EAN-13 " + text }, bits.split("").map((b, i) => b === "1" && /* @__PURE__ */ React.createElement("rect", { key: i, x: i, y: "0", width: "1.02", height: "40" }))), /* @__PURE__ */ React.createElement("span", null, text));
}
function QrCode({ value, size = 72 }) {
  const q = qrcode(0, "M");
  q.addData(value);
  q.make();
  const n = q.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return /* @__PURE__ */ React.createElement("svg", { className: "kl-qr", width: size, height: size, viewBox: `-2 -2 ${n + 4} ${n + 4}`, shapeRendering: "crispEdges", role: "img", "aria-label": "QR " + value }, /* @__PURE__ */ React.createElement("path", { d }));
}
function ShelfLabel({ name, origin, price, unit = "kg", allergens, binCode }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-label kl-label--shelf" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", { className: "kl-label__name" }, name), /* @__PURE__ */ React.createElement("span", null, "Origine : ", origin), /* @__PURE__ */ React.createElement("span", null, "Allergènes : ", allergens)), binCode && /* @__PURE__ */ React.createElement(QrCode, { value: binCode }), /* @__PURE__ */ React.createElement("output", null, eur(price), /* @__PURE__ */ React.createElement("small", null, " TTC / ", unit)));
}
function WeighingLabel({ name, weight, pricePerKg, total, dlc, lot, itemCode }) {
  const cents = String(Math.round(total * 100)).padStart(5, "0");
  return /* @__PURE__ */ React.createElement("div", { className: "kl-label kl-label--weigh" }, /* @__PURE__ */ React.createElement("b", { className: "kl-label__name" }, name), /* @__PURE__ */ React.createElement("dl", null, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Poids net"), /* @__PURE__ */ React.createElement("dd", null, weight, " kg")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Prix au kilo"), /* @__PURE__ */ React.createElement("dd", null, eur(pricePerKg))), /* @__PURE__ */ React.createElement("div", { className: "is-total" }, /* @__PURE__ */ React.createElement("dt", null, "À payer"), /* @__PURE__ */ React.createElement("dd", null, eur(total)))), /* @__PURE__ */ React.createElement("span", null, "DLC / DDM ", dlc, " · Lot ", lot), /* @__PURE__ */ React.createElement(Barcode, { digits: "21" + itemCode + cents }));
}
function RepackLabel({ name, weight, price, pricePerKg, dlc, lot, ingredients, allergens }) {
  return /* @__PURE__ */ React.createElement("div", { className: "kl-label kl-label--repack" }, /* @__PURE__ */ React.createElement("b", { className: "kl-label__name" }, name), /* @__PURE__ */ React.createElement("dl", null, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Poids net"), /* @__PURE__ */ React.createElement("dd", null, weight, " kg")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("dt", null, "Prix au kilo"), /* @__PURE__ */ React.createElement("dd", null, eur(pricePerKg))), /* @__PURE__ */ React.createElement("div", { className: "is-total" }, /* @__PURE__ */ React.createElement("dt", null, "Prix"), /* @__PURE__ */ React.createElement("dd", null, eur(price)))), /* @__PURE__ */ React.createElement("span", null, "Ingrédients : ", ingredients), /* @__PURE__ */ React.createElement("span", null, "Allergènes : ", /* @__PURE__ */ React.createElement("strong", null, allergens)), /* @__PURE__ */ React.createElement("span", null, "DLC / DDM ", dlc, " · Lot ", lot));
}
function PrintQueueItem({ product, type, reason, copies = 1, status = "pending", onPrint }) {
  const s = { pending: ["amber", "À imprimer"], printed: ["leaf", "Imprimée"], error: ["danger", "Échec"] }[status];
  return /* @__PURE__ */ React.createElement("div", { className: "kl-print" }, /* @__PURE__ */ React.createElement(Icon, { name: "printer", size: 24 }), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, product), /* @__PURE__ */ React.createElement("small", null, type, " · ", reason)), /* @__PURE__ */ React.createElement(Badge, { tone: s[0] }, s[1]), /* @__PURE__ */ React.createElement(QuantityStepper, { defaultValue: copies, min: 1, label: "Exemplaires" }), /* @__PURE__ */ React.createElement(Button, { variant: status === "pending" ? "primary" : "secondary", onClick: onPrint }, status === "pending" ? "Imprimer" : status === "error" ? "Réessayer" : "Réimprimer"));
}
window.Kilo = { Icon, Button, IconButton, SegmentedControl, Chip, TextField, SearchField, Select, QuantityStepper, Toggle, Checkbox, Numpad, Badge, ReasonTag, Banner, Toast, Dialog, EmptyState, SyncStatus, TopBar, SideNav, CategoryTabs, StepIndicator, ProductTile, TicketLine, TicketPanel, ScaleReadout, TarePicker, PaymentPanel, DayClose, ScanField, ReceptionLine, BinCard, DataTable, DlcBadge, LotTrace, StatCard, PriceBreakdown, PriceReviewCard, ShelfLabel, WeighingLabel, RepackLabel, PrintQueueItem, eur };
})();
