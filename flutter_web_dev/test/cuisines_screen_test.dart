//The cuisines page reads the stats counts and three samples per cuisine.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:what_dish_to_cook_today/api/api_client.dart';
import 'package:what_dish_to_cook_today/i18n/i18n.dart';
import 'package:what_dish_to_cook_today/screens/cuisines_screen.dart';
import 'package:what_dish_to_cook_today/state/app_state.dart';
import 'package:what_dish_to_cook_today/theme/app_theme.dart';
import 'package:what_dish_to_cook_today/theme/tokens.dart';

const _catalogue = {
  'cuisines.title': 'Cook by cuisine',
  'cuisines.subtitle': 'Five kitchens, one board.',
  'home.dishCount': '{n} dishes',
  'home.browseSeeAll': 'See all',
  'dishes.cuisineVietnamese': 'Vietnamese',
  'dishes.cuisineChinese': 'Chinese',
  'dishes.cuisineThai': 'Thai',
  'dishes.cuisineKorean': 'Korean',
  'dishes.cuisineJapanese': 'Japanese',
  'common.loading': 'Loading',
  'common.errorBody': 'Something went wrong.',
  'common.emptyTitle': 'Nothing here yet',
  'nav.home': 'Home',
  'nav.dishes': 'Dishes',
  'nav.cuisines': 'Cuisines',
  'nav.cookbook': 'Cookbook',
  'nav.homemade': 'Homemade',
  'nav.ingredients': 'Ingredients',
  'nav.about': 'About',
  'nav.searchPlaceholder': 'Search',
  'theme.label': 'Theme',
  'footer.browse': 'Browse',
  'footer.rights': '{year}',
};

const _headers = {'content-type': 'application/json; charset=utf-8'};

ApiClient _api(List<String> requested) {
  return ApiClient('http://test', client: MockClient((request) async {
    requested.add(request.url.toString());
    if (request.url.path == '/api/catalog/stats') {
      return http.Response(json.encode({
        'isSuccess': true,
        'data': {
          'dishes': 90,
          'ingredients': 101,
          'cuisines': [
            {'cuisine': 'vietnamese', 'count': 50},
            {'cuisine': 'chinese', 'count': 10},
            {'cuisine': 'thai', 'count': 10},
            {'cuisine': 'korean', 'count': 10},
            {'cuisine': 'japanese', 'count': 10},
          ],
        }
      }), 200, headers: _headers);
    }
    if (request.url.path == '/api/dish/selection/') {
      final cuisine = request.url.queryParameters['cuisine'];
      final rows = cuisine == 'thai'
          ? [
              {'id': 't1', 'name': 'Pad thai'},
              {'id': 't2', 'name': 'Green curry'},
              {'id': 't3', 'name': 'Tom yum'},
              {'id': 't4', 'name': 'Massaman curry'},
            ]
          : <Map<String, dynamic>>[];
      return http.Response(json.encode({'isSuccess': true, 'data': rows}), 200, headers: _headers);
    }
    return http.Response('{}', 200, headers: _headers);
  }));
}

void main() {
  testWidgets('five cuisine cards show their count and three sample dishes', (tester) async {
    tester.view.physicalSize = const Size(1200, 1600);
    tester.view.devicePixelRatio = 1;
    final requested = <String>[];
    final state = AppState(
      catalogues: {'en': I18n(_catalogue), 'vi': I18n(const {})},
      api: _api(requested),
    );
    await tester.pumpWidget(AppScope(
      state: state,
      child: MaterialApp(theme: boardTheme(BoardTokens.dark), home: const CuisinesScreen()),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Cook by cuisine'), findsOneWidget);
    expect(find.text('Vietnamese'), findsOneWidget);
    expect(find.text('50 dishes'), findsOneWidget);
    expect(find.text('10 dishes'), findsNWidgets(4));
    expect(find.text('See all'), findsNWidgets(5));
    expect(find.text('Pad thai'), findsOneWidget);
    expect(find.text('Tom yum'), findsOneWidget);
    //The fourth sample stays out; the card shows three
    expect(find.text('Massaman curry'), findsNothing);
    expect(requested.any((url) => url.contains('cuisine=thai')), isTrue);
  });
}
