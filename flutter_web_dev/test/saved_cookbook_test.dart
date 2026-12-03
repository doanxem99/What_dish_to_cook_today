//Saving a dish is one tap next to Vote; the cookbook lists saved and cooked dishes.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:what_dish_to_cook_today/api/api_client.dart';
import 'package:what_dish_to_cook_today/i18n/i18n.dart';
import 'package:what_dish_to_cook_today/screens/cookbook_screen.dart';
import 'package:what_dish_to_cook_today/screens/dish_detail_screen.dart';
import 'package:what_dish_to_cook_today/state/app_state.dart';
import 'package:what_dish_to_cook_today/theme/app_theme.dart';
import 'package:what_dish_to_cook_today/theme/tokens.dart';

const _catalogue = {
  'dish.ingredients': 'Ingredients',
  'dish.commentsTitle': 'Comments',
  'dish.commentPlaceholder': 'Write a comment',
  'dish.commentSubmit': 'Post comment',
  'dish.commentEmpty': 'No comments yet.',
  'dish.commentSignIn': 'Sign in to comment.',
  'dish.commentDeleteConfirm': 'Delete this comment?',
  'dish.vote': 'Vote',
  'dish.voted': 'Voted',
  'dish.save': 'Save',
  'dish.saved': 'Saved',
  'dish.cookAction': 'I cooked this',
  'dish.cookedToday': 'Cooked today',
  'dish.notFound': 'Dish not found',
  'cookbook.title': 'Your cookbook',
  'cookbook.subtitle': 'Saved and cooked dishes.',
  'cookbook.savedTitle': 'Saved',
  'cookbook.savedEmpty': 'Nothing saved yet. Open a dish and press Save.',
  'cookbook.cookedTitle': 'Cooked',
  'cookbook.cookedEmpty': 'Nothing cooked in the last 90 days.',
  'cookbook.loadError': 'The cookbook could not load.',
  'cookbook.signInTitle': 'Your cookbook needs a sign-in',
  'cookbook.signInBody': 'Sign in to see your saved dishes.',
  'common.loading': 'Loading',
  'common.errorBody': 'Something went wrong.',
  'common.errorTitle': 'Something broke',
  'common.retry': 'Retry',
  'common.emptyTitle': 'Nothing yet',
  'common.delete': 'Delete',
  'nav.home': 'Home',
  'nav.dishes': 'Dishes',
  'nav.cuisines': 'Cuisines',
  'nav.cookbook': 'Cookbook',
  'nav.homemade': 'Homemade',
  'nav.ingredients': 'Ingredients',
  'nav.about': 'About',
  'nav.signIn': 'Sign in',
  'nav.signUp': 'Sign up',
  'nav.searchPlaceholder': 'Search',
  'theme.label': 'Theme',
  'footer.browse': 'Browse',
  'footer.rights': '{year}',
};

http.Response _ok(Object body) {
  return http.Response(json.encode(body), 200, headers: {'content-type': 'application/json; charset=utf-8'});
}

http.Response _guest() {
  return http.Response(json.encode({'message': 'Unauthorized'}), 401,
      headers: {'content-type': 'application/json; charset=utf-8'});
}

ApiClient _detailApi({List<Map<String, dynamic>>? bodies, bool signedIn = true, bool alreadySaved = false}) {
  var saved = alreadySaved;
  return ApiClient('http://test', client: MockClient((request) async {
    final path = request.url.path;
    if (path == '/api/auth/me') {
      return signedIn ? _ok({'user': {'id': 'u1', 'username': 'demo'}}) : _guest();
    }
    if (path.startsWith('/api/dish/profile/get_dish_post/')) {
      return _ok({
        'status': 0,
        'data': {
          '_id': 'p1',
          'dish_id': 'd1',
          'name': 'Beef noodle soup',
          'short_detail': 'Broth',
          'profile_image': '',
          'points': 5,
          'ingredients': [],
          'display_blocks': []
        }
      });
    }
    if (path == '/api/ai/events') {
      if (request.method == 'GET') {
        final targetId = request.url.queryParameters['target_id'];
        final rows = saved && targetId == 'd1'
            ? [
                {
                  'id': 'e1',
                  'type': 'dish_saved',
                  'target_type': 'dish',
                  'target_id': 'd1',
                  'target_name': 'Beef noodle soup',
                  'created_at': '2026-11-25T08:00:00Z'
                }
              ]
            : <Map<String, dynamic>>[];
        return _ok({'rows': rows, 'total': rows.length, 'page': 1});
      }
      final body = Map<String, dynamic>.from(json.decode(request.body) as Map);
      bodies?.add(body);
      if (body['type'] == 'dish_saved') {
        saved = !saved;
      }
      return _ok({'status': 'ok', 'saved': saved});
    }
    return _ok({'isSuccess': true, 'data': []});
  }));
}

ApiClient _cookbookApi({bool signedIn = true}) {
  return ApiClient('http://test', client: MockClient((request) async {
    final path = request.url.path;
    if (path == '/api/auth/me') {
      return signedIn ? _ok({'user': {'id': 'u1', 'username': 'demo'}}) : _guest();
    }
    if (path == '/api/ai/events') {
      final type = request.url.queryParameters['type'];
      if (type == 'dish_saved') {
        return _ok({
          'rows': [
            {
              'id': 'e2',
              'type': 'dish_saved',
              'target_type': 'dish',
              'target_id': '64b000000000000000000001',
              'target_name': 'Pho Bo',
              'created_at': '2026-11-25T08:00:00Z'
            },
            {
              'id': 'e1',
              'type': 'dish_saved',
              'target_type': 'dish',
              'target_id': '64b000000000000000000001',
              'target_name': 'Pho Bo',
              'created_at': '2026-11-20T08:00:00Z'
            }
          ],
          'total': 2,
          'page': 1
        });
      }
      if (type == 'dish_cooked') {
        return _ok({
          'rows': [
            {
              'id': 'e3',
              'type': 'dish_cooked',
              'target_type': 'dish',
              'target_id': '64b000000000000000000002',
              'target_name': 'Green Curry',
              'created_at': '2026-11-24T08:00:00Z'
            }
          ],
          'total': 1,
          'page': 1
        });
      }
      return _ok({'rows': [], 'total': 0, 'page': 1});
    }
    return _ok({'isSuccess': true, 'data': []});
  }));
}

AppState _state(ApiClient api) {
  return AppState(
    catalogues: {'en': I18n(_catalogue), 'vi': I18n(const {})},
    api: api,
  );
}

Widget _shell(AppState state, Widget screen) {
  return AppScope(
    state: state,
    child: MaterialApp(
      theme: boardTheme(BoardTokens.dark),
      home: screen,
    ),
  );
}

void main() {
  testWidgets('the save button sits next to Vote and toggles its label', (tester) async {
    tester.view.physicalSize = const Size(1200, 1000);
    tester.view.devicePixelRatio = 1;
    final bodies = <Map<String, dynamic>>[];
    final state = _state(_detailApi(bodies: bodies));
    await state.refreshAccount();
    await tester.pumpWidget(_shell(state, const DishDetailScreen(postId: 'p1')));
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('vote-button')), findsOneWidget);
    expect(find.byKey(const ValueKey('save-button')), findsOneWidget);
    expect(find.text('Save'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('save-button')));
    await tester.pumpAndSettle();

    expect(bodies.any((body) => body['type'] == 'dish_saved' && body['target_id'] == 'd1'), isTrue);
    expect(find.text('Saved'), findsOneWidget);
    //Vote stays where it was: saving does not replace it
    expect(find.byKey(const ValueKey('vote-button')), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('save-button')));
    await tester.pumpAndSettle();
    expect(find.text('Save'), findsOneWidget);
  });

  testWidgets('a saved dish starts as Saved and a second press unsaves it', (tester) async {
    tester.view.physicalSize = const Size(1200, 1000);
    tester.view.devicePixelRatio = 1;
    final bodies = <Map<String, dynamic>>[];
    final state = _state(_detailApi(bodies: bodies, alreadySaved: true));
    await state.refreshAccount();
    await tester.pumpWidget(_shell(state, const DishDetailScreen(postId: 'p1')));
    await tester.pumpAndSettle();

    expect(find.text('Saved'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('save-button')));
    await tester.pumpAndSettle();

    expect(bodies.any((body) => body['type'] == 'dish_saved' && body['target_id'] == 'd1'), isTrue);
    expect(find.text('Save'), findsOneWidget);
  });

  testWidgets('a guest cookbook explains the sign-in and asks for no history', (tester) async {
    tester.view.physicalSize = const Size(1200, 1000);
    tester.view.devicePixelRatio = 1;
    final state = _state(_cookbookApi(signedIn: false));
    await state.refreshAccount();
    await tester.pumpWidget(_shell(state, const CookbookScreen()));
    await tester.pumpAndSettle();

    expect(find.text('YOUR COOKBOOK NEEDS A SIGN-IN'), findsOneWidget);
    expect(find.text('Sign in to see your saved dishes.'), findsOneWidget);
    expect(find.byKey(const ValueKey('cookbook-signin')), findsOneWidget);
    expect(find.text('Pho Bo'), findsNothing);
  });

  testWidgets('the cookbook lists saved and cooked dishes once each', (tester) async {
    tester.view.physicalSize = const Size(1200, 1400);
    tester.view.devicePixelRatio = 1;
    final state = _state(_cookbookApi());
    await state.refreshAccount();
    await tester.pumpWidget(_shell(state, const CookbookScreen()));
    await tester.pumpAndSettle();

    expect(find.text('Pho Bo'), findsOneWidget);
    expect(find.text('Green Curry'), findsOneWidget);
    expect(find.text('Nothing saved yet. Open a dish and press Save.'), findsNothing);
    expect(find.text('Nothing cooked in the last 90 days.'), findsNothing);
  });

  testWidgets('coming back from a dish reloads the cookbook', (tester) async {
    tester.view.physicalSize = const Size(1200, 1400);
    tester.view.devicePixelRatio = 1;
    var savedCalls = 0;
    final api = ApiClient('http://test', client: MockClient((request) async {
      if (request.url.path == '/api/auth/me') {
        return _ok({'user': {'id': 'u1', 'username': 'demo'}});
      }
      if (request.url.path == '/api/ai/events') {
        final type = request.url.queryParameters['type'];
        if (type == 'dish_saved') {
          savedCalls++;
          //The dish screen changed the book; the second read returns the new answer
          final rows = savedCalls == 1
              ? [
                  {
                    'id': 'e1',
                    'type': 'dish_saved',
                    'target_type': 'dish',
                    'target_id': '64b000000000000000000001',
                    'target_name': 'Pho Bo',
                    'created_at': '2026-11-20T08:00:00Z'
                  }
                ]
              : [
                  {
                    'id': 'e2',
                    'type': 'dish_saved',
                    'target_type': 'dish',
                    'target_id': '64b000000000000000000002',
                    'target_name': 'Green Curry',
                    'created_at': '2026-11-25T08:00:00Z'
                  }
                ];
          return _ok({'rows': rows, 'total': rows.length, 'page': 1});
        }
        return _ok({'rows': [], 'total': 0, 'page': 1});
      }
      return _ok({'isSuccess': true, 'data': []});
    }));
    final state = _state(api);
    await state.refreshAccount();
    await tester.pumpWidget(AppScope(
      state: state,
      child: MaterialApp(
        theme: boardTheme(BoardTokens.dark),
        home: const CookbookScreen(),
        onGenerateRoute: (settings) => MaterialPageRoute(
          settings: settings,
          builder: (routeContext) => Scaffold(
            body: Center(
              child: TextButton(
                key: const ValueKey('leave-dish'),
                onPressed: () => Navigator.pop(routeContext),
                child: const Text('dish-route'),
              ),
            ),
          ),
        ),
      ),
    ));
    await tester.pumpAndSettle();

    expect(find.text('Pho Bo'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('cookbook-dish_saved-64b000000000000000000001')));
    await tester.pumpAndSettle();
    expect(find.text('dish-route'), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('leave-dish')));
    await tester.pumpAndSettle();

    expect(savedCalls, greaterThanOrEqualTo(2));
    expect(find.text('Green Curry'), findsOneWidget);
    expect(find.text('Pho Bo'), findsNothing);
  });

  testWidgets('an empty cookbook explains how a dish gets there', (tester) async {
    tester.view.physicalSize = const Size(1200, 1400);
    tester.view.devicePixelRatio = 1;
    final state = _state(ApiClient('http://test', client: MockClient((request) async {
      if (request.url.path == '/api/auth/me') {
        return _ok({'user': {'id': 'u1', 'username': 'demo'}});
      }
      return _ok({'rows': [], 'total': 0, 'page': 1});
    })));
    await state.refreshAccount();
    await tester.pumpWidget(_shell(state, const CookbookScreen()));
    await tester.pumpAndSettle();

    expect(find.text('Nothing saved yet. Open a dish and press Save.'), findsOneWidget);
    expect(find.text('Nothing cooked in the last 90 days.'), findsOneWidget);
  });
}
