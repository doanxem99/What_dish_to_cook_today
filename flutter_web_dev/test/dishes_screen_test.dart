//List and grid read the same selection answer; the phone row stays compact.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:what_dish_to_cook_today/api/api_client.dart';
import 'package:what_dish_to_cook_today/app.dart';
import 'package:what_dish_to_cook_today/i18n/i18n.dart';
import 'package:what_dish_to_cook_today/widgets/dish_filter_sheet.dart';

const _catalogue = {
  'dishes.title': 'Dishes',
  'dishes.board': 'Your board',
  'dishes.subtitle': 'Everything in the shared catalog.',
  'dishes.needs': 'Needs: {list}',
  'nav.home': 'Home',
  'dishes.noMatches': 'No matches for {q}',
  'dishes.clearSearch': 'Clear search',
  'dishes.emptyCatalog': 'The catalog is empty.',
  'dishes.view': 'View',
  'dishes.listView': 'List view',
  'dishes.gridView': 'Grid view',
  'dishes.filters': 'Filters',
  'dishes.filtersTitle': 'Narrow the board',
  'dishes.cuisine': 'Cuisine',
  'dishes.cuisineThai': 'Thai',
  'dishes.cookTime': 'Cook time',
  'dishes.timeAny': 'Any',
  'dishes.timeUnder30': 'Under 30 min',
  'dishes.time30to60': '30-60 min',
  'dishes.timeOver60': 'Over 60 min',
  'dishes.cookable': 'I can cook it now',
  'dishes.hasPhoto': 'Has a photo',
  'dishes.missing': 'Missing ingredients',
  'dishes.missingAny': 'Any',
  'dishes.missingZero': '0',
  'dishes.missingOne': '1',
  'dishes.missingTwo': '2+',
  'dishes.sort': 'Sort',
  'dishes.sortMatch': 'Best match',
  'dishes.sortName': 'Name',
  'dishes.sortQuickest': 'Quickest',
  'dishes.apply': 'Apply',
  'dishes.reset': 'Reset',
  'dishes.noFilterMatches': 'No dish matches these filters.',
  'common.loading': 'Loading',
  'common.errorTitle': 'Something broke',
  'common.errorBody': 'Try again.',
  'common.retry': 'Retry',
  'common.emptyTitle': 'Nothing yet',
  'home.pickerTitle': 'Your ingredients',
  'nav.dishes': 'Dishes',
  'nav.homemade': 'Homemade',
  'nav.ingredients': 'Ingredients',
  'nav.about': 'About',
  'nav.searchPlaceholder': 'Search',
  'footer.browse': 'Browse',
  'footer.rights': '{year}',
};

ApiClient _api({List<Uri>? requests}) {
  return ApiClient('http://test', client: MockClient((request) async {
    requests?.add(request.url);
    if (request.url.path.startsWith('/api/dish/selection')) {
      return http.Response(
          json.encode({
            'isSuccess': true,
            'data': [
              {
                'id': 'd1',
                'name': 'Beef noodle soup',
                'name_vi': 'Phở bò',
                'short_detail': 'Long-simmered broth with aromatics and herbs.',
                'profile_image': null,
                'match_count': 2,
                'total_ingredients': 2,
                'ingredients_detail': [
                  {'id': 'i1', 'name': 'Beef', 'name_vi': 'Thịt bò'},
                  {'id': 'i2', 'name': 'Ginger', 'name_vi': 'Gừng'}
                ],
                'missing': [
                  {'id': 'i9', 'name': 'Lime', 'name_vi': 'Chanh'}
                ]
              },
              {
                'id': 'd2',
                'name': 'Fish soup',
                'name_vi': 'Canh cá',
                'short_detail': 'Sour soup.',
                'profile_image': null,
                'match_count': 0,
                'total_ingredients': 3,
                'ingredients_detail': [
                  {'id': 'i3', 'name': 'Fish', 'name_vi': 'Cá'}
                ]
              }
            ]
          }),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'});
    }
    return http.Response('{"isSuccess":true,"data":[]}', 200,
        headers: {'content-type': 'application/json; charset=utf-8'});
  }));
}

Widget _app({List<Uri>? requests}) {
  return BoardApp(
    catalogues: {'en': I18n(_catalogue), 'vi': I18n(const {})},
    api: _api(requests: requests),
  );
}

void main() {
  testWidgets('phone list rows stay compact and keep ingredients', (tester) async {
    tester.view.physicalSize = const Size(360, 900);
    tester.view.devicePixelRatio = 1;
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Dishes').first);
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('row-d1')), findsOneWidget);
    expect(find.text('Beef · Ginger'), findsOneWidget);
    expect(find.text('Needs: Lime'), findsOneWidget);
    expect(find.text('Long-simmered broth with aromatics and herbs.'), findsNothing);
  });

  testWidgets('grid view shows cards with the description clamped', (tester) async {
    tester.view.physicalSize = const Size(1200, 900);
    tester.view.devicePixelRatio = 1;
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Dishes').first);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Grid view'));
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('card-d1')), findsOneWidget);
    expect(find.text('Long-simmered broth with aromatics and herbs.'), findsOneWidget);
    final description = tester.widget<Text>(find.text('Long-simmered broth with aromatics and herbs.'));
    expect(description.maxLines, 2);
    expect(description.overflow, TextOverflow.ellipsis);
    expect(tester.getSize(find.byKey(const ValueKey('card-d1'))).height, 300);
    final name = tester.widget<Text>(find.text('Beef noodle soup'));
    expect(name.maxLines, 1);
    expect(name.overflow, TextOverflow.ellipsis);
  });

  testWidgets('grid cards keep the phone height without overflowing', (tester) async {
    tester.view.physicalSize = const Size(320, 900);
    tester.view.devicePixelRatio = 1;
    await tester.pumpWidget(_app());
    await tester.pumpAndSettle();

    await tester.tap(find.text('Dishes').first);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Grid view'));
    await tester.pumpAndSettle();

    expect(tester.getSize(find.byKey(const ValueKey('card-d1'))).height, 320);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a URL seeds the dishes screen with filters', (tester) async {
    tester.view.physicalSize = const Size(1200, 900);
    tester.view.devicePixelRatio = 1;
    final requests = <Uri>[];
    await tester.pumpWidget(_app(requests: requests));
    await tester.pumpAndSettle();

    final navigator = tester.state<NavigatorState>(find.byType(Navigator).first);
    navigator.pushNamed('/dishes?cuisine=thai&max_time=30');
    await tester.pumpAndSettle();

    final last = requests.last;
    expect(last.queryParameters['cuisine'], 'thai');
    expect(last.queryParameters['max_time'], '30');
    expect(find.text('2'), findsOneWidget);
  });

  testWidgets('the filter sheet narrows the board and counts active filters', (tester) async {
    tester.view.physicalSize = const Size(1200, 900);
    tester.view.devicePixelRatio = 1;
    final requests = <Uri>[];
    await tester.pumpWidget(_app(requests: requests));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Dishes').first);
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('filter-button')));
    await tester.pumpAndSettle();
    expect(find.text('Narrow the board'), findsOneWidget);

    await tester.tap(find.text('Thai'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('filter-time')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Under 30 min').last);
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.byKey(const ValueKey('filter-apply')));
    await tester.tap(find.byKey(const ValueKey('filter-apply')));
    await tester.pumpAndSettle();

    final last = requests.last;
    expect(last.queryParameters['cuisine'], 'thai');
    expect(last.queryParameters['max_time'], '30');
    expect(find.text('2'), findsOneWidget);
  });

  test('a non-default sort counts as an active filter and the default does not', () {
    expect(const DishFilters().activeCount, 0);
    expect(const DishFilters(cuisine: 'thai', maxTime: 30, sort: 'name').activeCount, 3);
    expect(const DishFilters(cuisine: 'thai', maxTime: 30, sort: 'match').activeCount, 2);
  });

  testWidgets('a keyword empty state clears the search', (tester) async {
    tester.view.physicalSize = const Size(390, 900);
    tester.view.devicePixelRatio = 1;
    final requests = <Uri>[];
    await tester.pumpWidget(_app(requests: requests));
    await tester.pumpAndSettle();

    final navigator = tester.state<NavigatorState>(find.byType(Navigator).first);
    navigator.pushNamed('/dishes?q=nosuchdish');
    await tester.pumpAndSettle();

    expect(find.text('No matches for nosuchdish'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('clear-search')));
    await tester.pumpAndSettle();

    final last = requests.last;
    expect(last.path, '/api/dish/selection/');
    expect(last.queryParameters['q'], isNull);
    expect(find.text('No matches for nosuchdish'), findsNothing);
  });
}
