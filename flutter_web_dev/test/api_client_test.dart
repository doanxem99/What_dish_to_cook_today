import 'package:flutter_test/flutter_test.dart';
import 'package:what_dish_to_cook_today/api/api_client.dart';

void main() {
  final client = ApiClient('http://localhost:3000/');

  test('thumbUrl builds the route query from the stored path and width', () {
    expect(
      client.thumbUrl('public/pictures/dishes/pho bo.jpg', 320),
      'http://localhost:3000/api/image/thumb?path=public%2Fpictures%2Fdishes%2Fpho%20bo.jpg&w=320',
    );
    expect(
      client.thumbUrl('public\\pictures\\dishes\\a.png', 160),
      'http://localhost:3000/api/image/thumb?path=public%2Fpictures%2Fdishes%2Fa.png&w=160',
    );
  });

  test('thumbUrl snaps an unknown width to the nearest allowed width', () {
    expect(client.thumbUrl('public/a.png', 500), endsWith('&w=480'));
    expect(client.thumbUrl('public/a.png', 100), endsWith('&w=160'));
    expect(client.thumbUrl('public/a.png', 2000), endsWith('&w=960'));
    expect(client.thumbUrl('public/a.png'), endsWith('&w=160'));
  });

  test('thumbUrl returns empty for an empty path', () {
    expect(client.thumbUrl('', 320), '');
  });
}
