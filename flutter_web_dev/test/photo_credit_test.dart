//Photo credit comes from the API, never from the image path.
import 'package:flutter_test/flutter_test.dart';
import 'package:what_dish_to_cook_today/api/models.dart';
import 'package:what_dish_to_cook_today/i18n/i18n.dart';

void main() {
  test('shared catalogue placeholders interpolate', () {
    final i18n = I18n({'dish.photoCredit': 'Photo: {author} · {license}'});
    expect(i18n.t('dish.photoCredit', {'author': 'Khanh', 'license': 'CC BY 4.0'}),
        'Photo: Khanh · CC BY 4.0');
  });

  test('a catalog post carries its credit', () {
    final post = DishPost.fromJson({
      'name': 'Tomato',
      'image_credit': {
        'artist': 'George Chernilevsky',
        'license': 'CC BY 4.0',
        'source': 'https://commons.wikimedia.org/wiki/File:Tomato.jpg'
      }
    });

    expect(post.imageCredit!['artist'], 'George Chernilevsky');
    expect(post.imageCredit!['license'], 'CC BY 4.0');
    expect(post.imageCredit!['source'], 'https://commons.wikimedia.org/wiki/File:Tomato.jpg');
  });

  test('a user post without a credit reads null', () {
    final post = DishPost.fromJson({'name': 'A user dish', 'image_credit': null});
    expect(post.imageCredit, isNull);
    expect(DishPost.fromJson({'name': 'Older answer'}).imageCredit, isNull);
  });
}
