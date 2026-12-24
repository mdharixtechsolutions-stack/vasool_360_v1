import 'dart:io';
import 'dart:math' as math;

import 'package:image/image.dart' as img;

void main() {
  final sourceFile = File('ios/vasool.png');
  final source = img.decodeImage(sourceFile.readAsBytesSync());
  if (source == null) {
    throw StateError('Could not read ${sourceFile.path} as an image.');
  }

  var minX = source.width;
  var minY = source.height;
  var maxX = -1;
  var maxY = -1;
  for (var y = 0; y < source.height; y++) {
    for (var x = 0; x < source.width; x++) {
      final pixel = source.getPixel(x, y);
      if (pixel.r < 245 || pixel.g < 245 || pixel.b < 245) {
        minX = math.min(minX, x);
        minY = math.min(minY, y);
        maxX = math.max(maxX, x);
        maxY = math.max(maxY, y);
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    throw StateError('No logo pixels were found in ${sourceFile.path}.');
  }

  final crop = img.copyCrop(
    source,
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  );
  const canvasSize = 1024;
  const logoFill = 0.82;
  final scale = canvasSize * logoFill / math.max(crop.width, crop.height);
  final logo = img.copyResize(
    crop,
    width: (crop.width * scale).round(),
    height: (crop.height * scale).round(),
    interpolation: img.Interpolation.cubic,
  );
  final canvas = img.Image(width: canvasSize, height: canvasSize);
  img.fill(canvas, color: img.ColorRgb8(255, 255, 255));
  img.compositeImage(
    canvas,
    logo,
    dstX: (canvasSize - logo.width) ~/ 2,
    dstY: (canvasSize - logo.height) ~/ 2,
  );

  final destination = File('assets/vasool_app_icon.png');
  destination.parent.createSync(recursive: true);
  destination.writeAsBytesSync(img.encodePng(canvas));
  stdout.writeln('Generated ${destination.path} from ${sourceFile.path}.');
}
