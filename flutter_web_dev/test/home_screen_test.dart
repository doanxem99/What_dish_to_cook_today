//The picker is the product's front door: choose ingredients, then find dishes.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:what_dish_to_cook_today/api/api_client.dart';
import 'package:what_dish_to_cook_today/app.dart';
import 'package:what_dish_to_cook_today/i18n/i18n.dart';

const _catalogue = {
  'home.pickerTitle': 'Your ingredients',
  'home.find': 'Find dishes',
  'home.needOne': 'Pick at least one ingredient',
  'home.ready': '{n} ingredient ready',
  'home.clear': 'Clear',
  'home.pickerPlaceholder': 'Search ingredients',
  'home.chosenEmpty': 'Nothing chosen yet',
  'home.dishOfDay': 'Dish of the day',
  'home.howTitle': 'How it works',
  'home.title': 'What can I cook today?',
  'home.subtitle': 'Start with what you have.',
  'ingredients.food': 'Food',
  'ingredients.spice': 'Spice',
  'ingredients.fruit': 'Fruit',
  'ingredients.other': 'Other',
  'common.loading': 'Loading',
  'common.emptyTitle': 'Nothing here yet',
  'common.errorBody': 'Something went wrong.',
  'nav.dishes': 'Dishes',
  'nav.homemade': 'Homemade',
  'nav.ingredients': 'Ingredients',
  'nav.about': 'About',
  'nav.searchPlaceholder': 'Search',
  'footer.browse': 'Browse',
  'footer.rights': '{year}',
};

//Sections added to the front door in phase 4
const _sectionCatalogue = {
  ..._catalogue,
  'home.browseTitle': 'Browse by cuisine',
  'home.browseSeeAll': 'See all',
  'home.dishCount': '{n} dishes',
  'home.statsTitle': 'In the catalog',
  'home.statsDishes': 'dishes',
  'home.statsIngredients': 'ingredients',
  'home.statsCuisines': 'cuisines',
  'home.popularTitle': 'Most voted',
  'home.popularNote': 'Ranked by votes',
  'home.votes': '{n} votes',
  'home.closingBoard': 'Open the full board',
  'dishes.cuisineVietnamese': 'Vietnamese',
  'dishes.cuisineChinese': 'Chinese',
  'dishes.cuisineThai': 'Thai',
  'dishes.cuisineKorean': 'Korean',
  'dishes.cuisineJapanese': 'Japanese',
};

ApiClient _client() {
  return ApiClient('http://test', client: MockClient((request) async {
    final path = request.url.path;
    if (path.startsWith('/api/ingredient/search/keyword/')) {
      return http.Response(json.encode([
        {'id': 'i2', 'name': 'Ginger', 'name_vi': 'Gừng', 'type': 'Spice'}
      ]), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    }
    if (path.startsWith('/api/ingredient/selection')) {
      return http.Response(json.encode({
        'isSuccess': true,
        'data': [
          {'id': 'i1', 'name': 'Fish', 'name_vi': 'Cá', 'type': 'Food'},
          {'id': 'i3', 'name': 'Lime', 'name_vi': 'Chanh', 'type': 'Fruit'}
        ]
      }), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    }
    if (path.startsWith('/api/dish/profile/get_best_dish_post')) {
      return http.Response(json.encode({'status': 1, 'data': null}), 200, headers: {'content-type': 'application/json; charset=utf-8'});
    }
    return http.Response('{}', 200, headers: {'content-type': 'application/json; charset=utf-8'});
  }));
}

Widget _app() {
  return BoardApp(
    catalogues: {'en': I18n(_catalogue), 'vi': I18n(const {})},
    api: _client(),
  );
}

ApiClient _sectionClient({List<Uri>? requests, List<Map<String, dynamic>>? popularRows}) {
  const headers = {'content-type': 'application/json; charset=utf-8'};
  Map<String, dynamic> envelope(dynamic data) => {'isSuccess': true, 'data': data};

  return ApiClient('http://test', client: MockClient((request) async {
    requests?.add(request.url);
    final path = request.url.path;
    if (path == '/api/catalog/stats') {
      return http.Response(json.encode(envelope({
        'dishes': 90,
        'ingredients': 101,
        'cuisines': [
          {'cuisine': 'vietnamese', 'count': 50},
          {'cuisine': 'chinese', 'count': 10},
          {'cuisine': 'thai', 'count': 10},
          {'cuisine': 'korean', 'count': 10},
          {'cuisine': 'japanese', 'count': 10},
        ],
      })), 200, headers: headers);
    }
    if (path == '/api/dish/selection/') {
      final cuisine = request.url.queryParameters['cuisine'];
      if (cuisine == 'thai') {
        return http.Response(json.encode(envelope([
          {'id': 't1', 'name': 'Pad thai'},
          {'id': 't2', 'name': 'Green curry'},
          {'id': 't3', 'name': 'Tom yum'},
        ])), 200, headers: headers);
      }
      if (cuisine == null) {
        return http.Response(json.encode(envelope(popularRows ?? [
          {'id': 'p1', 'name': 'Warm dish', 'points': 1},
          {'id': 'p2', 'name': 'Hot dish', 'points': 4},
          {'id': 'p3', 'name': 'Zero dish', 'points': 0},
          {'id': 'p4', 'name': 'Cold dish', 'points': 2},
        ])), 200, headers: headers);
      }
      return http.Response(json.encode(envelope(const [])), 200, headers: headers);
    }
    if (path.startsWith('/api/ingredient/selection')) {
      return http.Response(json.encode(envelope(const [])), 200, headers: headers);
    }
    if (path.startsWith('/api/dish/profile/get_best_dish_post')) {
      return http.Response(json.encode({'status': 1, 'data': null}), 200, headers: headers);
    }
    return http.Response('{}', 200, headers: headers);
  }));
}

void main() {
  testWidgets('CTA without a basket asks for one ingredient', (tester) async {
    tester.view.physicalSize = const Size(360, 720);
    tester.view.devicePixelRatio = 1;
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Find dishes'));
    await tester.tap(find.text('Find dishes'));
    await tester.pump();

    expect(find.text('Pick at least one ingredient'), findsOneWidget);
  });

  testWidgets('tapping an ingredient fills the basket and the ready count', (tester) async {
    tester.view.physicalSize = const Size(360, 720);
    tester.view.devicePixelRatio = 1;
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    expect(find.text('+ Fish'), findsOneWidget);
    await tester.tap(find.text('+ Fish'));
    await tester.pump();

    expect(find.text('1 INGREDIENT READY'), findsOneWidget);
  });

  testWidgets('rails, catalog counts and the vote-ranked row read the real payloads', (tester) async {
    tester.view.physicalSize = const Size(1280, 2400);
    tester.view.devicePixelRatio = 1;
    final requests = <Uri>[];
    await tester.pumpWidget(BoardApp(
      catalogues: {'en': I18n(_sectionCatalogue), 'vi': I18n(const {})},
      api: _sectionClient(requests: requests),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Browse by cuisine'), findsOneWidget);
    expect(find.text('Thai'), findsOneWidget);
    expect(find.text('See all'), findsNWidgets(5));
    expect(find.text('50 dishes'), findsOneWidget);
    expect(find.text('10 dishes'), findsNWidgets(4));
    expect(find.text('Pad thai'), findsOneWidget);

    await tester.ensureVisible(find.text('IN THE CATALOG'));
    expect(find.text('90'), findsOneWidget);
    expect(find.text('101'), findsOneWidget);
    expect(find.text('5'), findsOneWidget);

    await tester.ensureVisible(find.text('Most voted'));
    expect(find.text('4 votes'), findsOneWidget);
    expect(find.text('Zero dish'), findsNothing);
    expect(
      tester.getTopLeft(find.text('Hot dish')).dy,
      lessThan(tester.getTopLeft(find.text('Cold dish')).dy),
    );

    //The home page must not ask for the full board or the full cuisine lists
    final rails = requests.where((url) =>
        url.path == '/api/dish/selection/' && url.queryParameters.containsKey('cuisine'));
    expect(rails.length, 5);
    expect(rails.every((url) => url.queryParameters['limit'] == '3'), isTrue);

    final popular = requests.singleWhere((url) => url.queryParameters['sort'] == 'votes');
    expect(popular.queryParameters['limit'], '3');
  });

  testWidgets('hides Most voted when no dish has a vote', (tester) async {
    tester.view.physicalSize = const Size(1280, 2400);
    tester.view.devicePixelRatio = 1;
    await tester.pumpWidget(BoardApp(
      catalogues: {'en': I18n(_sectionCatalogue), 'vi': I18n(const {})},
      api: _sectionClient(popularRows: [
        {'id': 'z1', 'name': 'Zero one', 'points': 0},
        {'id': 'z2', 'name': 'Zero two', 'points': 0},
        {'id': 'z3', 'name': 'Zero three', 'points': 0},
      ]),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Most voted'), findsNothing);
    expect(find.text('Zero one'), findsNothing);
  });
}
