import 'dart:async';

import 'package:flutter/material.dart';

import '../api/models.dart';
import '../shell/app_shell.dart';
import '../state/app_state.dart';
import '../theme/tokens.dart';
import '../widgets/board_card.dart';

const _types = ['Food', 'Spice', 'Fruit', 'Other'];

const _cuisines = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese'];

const _cuisineKeys = {
  'vietnamese': 'dishes.cuisineVietnamese',
  'chinese': 'dishes.cuisineChinese',
  'thai': 'dishes.cuisineThai',
  'korean': 'dishes.cuisineKorean',
  'japanese': 'dishes.cuisineJapanese',
};

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _search = TextEditingController();
  final List<IngredientRef> _catalog = [];
  final List<IngredientRef> _found = [];
  DishPost? _best;
  Map<String, List<DishPreview>> _rails = {};
  final List<DishPreview> _popular = [];
  Map<String, int> _cuisineCounts = {};
  int? _statsDishes;
  int? _statsIngredients;
  int? _statsCuisines;

  bool _loading = true;
  bool _failed = false;
  bool _loadingBest = true;
  bool _needIngredient = false;
  bool _started = false;
  Timer? _debounce;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) {
      return;
    }
    _started = true;
    _loadCatalog();
    _loadBest();
    _loadSections();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _loadCatalog() async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final payload = await AppScope.of(context).api.getJson('/api/ingredient/selection/');
      if (!mounted) {
        return;
      }
      setState(() => _catalog
        ..clear()
        ..addAll(IngredientRef.listFromJson(payload)));
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _failed = true);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _loadBest() async {
    try {
      final payload = await AppScope.of(context).api.getJson('/api/dish/profile/get_best_dish_post');
      if (!mounted) {
        return;
      }
      setState(() {
        _best = payload == null ? null : DishPost.fromJson(payload);
      });
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _best = null);
    } finally {
      if (mounted) {
        setState(() => _loadingBest = false);
      }
    }
  }

  Future<void> _loadSections() async {
    await Future.wait([_loadStats(), _loadRails(), _loadPopular()]);
  }

  Future<void> _loadStats() async {
    try {
      final payload = await AppScope.of(context).api.getJson('/api/catalog/stats');
      if (!mounted || payload is! Map) {
        return;
      }
      final dishes = payload['dishes'];
      final ingredients = payload['ingredients'];
      final cuisines = payload['cuisines'];
      if (dishes is! num || ingredients is! num || cuisines is! List) {
        return;
      }
      final counts = <String, int>{};
      for (final row in cuisines.whereType<Map>()) {
        final cuisine = row['cuisine'];
        final count = row['count'];
        if (cuisine is String && count is num) {
          counts[cuisine] = count.toInt();
        }
      }
      setState(() {
        _statsDishes = dishes.toInt();
        _statsIngredients = ingredients.toInt();
        _statsCuisines = counts.length;
        _cuisineCounts = counts;
      });
    } catch (_) {
      //The picker and the rails still work without the strip.
    }
  }

  Future<void> _loadRails() async {
    final loaded = <String, List<DishPreview>>{for (final cuisine in _cuisines) cuisine: const <DishPreview>[]};
    await Future.wait(_cuisines.map((cuisine) async {
      try {
        final payload = await AppScope.of(context).api.getJson('/api/dish/selection/?cuisine=$cuisine&limit=3&sort=name');
        loaded[cuisine] = DishPreview.listFromJson(payload);
      } catch (_) {
        //An empty rail is a state, not a crash.
      }
    }));
    if (!mounted) {
      return;
    }
    setState(() => _rails = loaded);
  }

  Future<void> _loadPopular() async {
    try {
      final payload = await AppScope.of(context).api.getJson('/api/dish/selection/?sort=votes&limit=3');
      if (!mounted) {
        return;
      }
      //Votes live on the best post; the server ranks and caps the rows.
      final rows = DishPreview.listFromJson(payload).where((row) => row.points > 0);
      setState(() => _popular
        ..clear()
        ..addAll(rows.take(3)));
    } catch (_) {
      //No votes to show: the section stays hidden rather than inventing a rank.
    }
  }

  void _queueSearch(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 250), () => _searchIngredients(value));
  }

  Future<void> _searchIngredients(String value) async {
    final term = value.trim();
    if (term.isEmpty) {
      setState(() => _found.clear());
      return;
    }
    try {
      final payload = await AppScope.of(context).api.getJson('/api/ingredient/search/keyword/${Uri.encodeComponent(term)}');
      if (!mounted) {
        return;
      }
      setState(() => _found
        ..clear()
        ..addAll(IngredientRef.listFromJson(payload)));
    } catch (_) {
      if (!mounted) {
        return;
      }
      setState(() => _found.clear());
    }
  }

  void _choose(IngredientRef ingredient) {
    final state = AppScope.of(context);
    state.toggleIngredient(ingredient.toBasketItem());
    setState(() => _needIngredient = false);
  }

  void _find() {
    final state = AppScope.of(context);
    if (state.basket.isEmpty) {
      setState(() => _needIngredient = true);
      return;
    }
    Navigator.pushNamed(context, '/dishes');
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final tokens = BoardTokens.of(state.isLight);
    final source = _search.text.trim().isEmpty ? _catalog : _found;
    final groups = <String, List<IngredientRef>>{};
    for (final type in _types) {
      final rows = source.where((item) => item.type == type).toList();
      if (rows.isNotEmpty) {
        groups[type] = rows;
      }
    }

    final picker = BoardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t('home.pickerTitle').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
          const SizedBox(height: 8),
          SizedBox(
            height: 34,
            child: TextField(
              controller: _search,
              onChanged: _queueSearch,
              style: TextStyle(fontSize: 13, color: tokens.ink),
              decoration: InputDecoration(hintText: state.t('home.pickerPlaceholder')),
            ),
          ),
          if (_loading) _stateLine(state.t('common.loading')),
          if (_failed) ...[
            _stateLine(state.t('common.errorBody')),
            BoardButton(label: state.t('common.retry'), onPressed: _loadCatalog),
          ],
          if (!_loading && !_failed && groups.isEmpty) _stateLine(state.t('common.emptyTitle')),
          for (final entry in groups.entries) ...[
            const SizedBox(height: 12),
            Text(state.t('ingredients.${entry.key.toLowerCase()}').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final item in entry.value)
                  BoardChip(
                    label: '${state.isChosen(item.id) ? '−' : '+'} ${item.label(state.locale)}',
                    active: state.isChosen(item.id),
                    onTap: () => _choose(item),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 20),
          Row(
            children: [
              Text(state.t('home.find').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
              const Spacer(),
              if (state.basket.isNotEmpty)
                GestureDetector(
                  onTap: () => setState(state.clearBasket),
                  child: Text(state.t('home.clear'), style: TextStyle(fontSize: 12, color: tokens.dim)),
                ),
            ],
          ),
          const SizedBox(height: 8),
          if (state.basket.isEmpty)
            Text(state.t('home.chosenEmpty'), style: TextStyle(fontSize: 13, color: tokens.dim))
          else
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final item in state.basket)
                  BoardChip(
                    label: item.label(state.locale),
                    onRemove: () => setState(() => state.removeIngredient(item.id)),
                  ),
              ],
            ),
          if (_needIngredient) ...[
            const SizedBox(height: 8),
            Text(state.t('home.needOne'), style: TextStyle(fontSize: 13, color: tokens.danger)),
          ],
          const SizedBox(height: 12),
          BoardButton(label: state.t('home.find'), primary: true, onPressed: _find),
          if (state.basket.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              state.t('home.ready', {'n': '${state.basket.length}'}).toUpperCase(),
              style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim),
            ),
          ],
        ],
      ),
    );

    final aside = BoardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t('home.dishOfDay').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
          if (_loadingBest)
            _stateLine(state.t('common.loading'))
          else if (_best == null)
            _stateLine(state.t('common.emptyTitle'))
          else ...[
            const SizedBox(height: 8),
            Text(_best!.label(state.locale), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 4),
            Text(_best!.detail(state.locale), style: TextStyle(fontSize: 13, color: tokens.dim)),
            const SizedBox(height: 12),
            BoardButton(
              label: state.t('common.open'),
              onPressed: () => Navigator.pushNamed(context, '/dish', arguments: {'post_id': _best!.id}),
            ),
          ],
        ],
      ),
    );

    return AppShell(
      active: '/',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t('home.title'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 6),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620),
            child: Text(state.t('home.subtitle'), style: TextStyle(fontSize: 14, color: tokens.dim)),
          ),
          const SizedBox(height: 16),
          LayoutBuilder(builder: (context, constraints) {
            if (constraints.maxWidth >= 1024) {
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(flex: 2, child: picker),
                  const SizedBox(width: 16),
                  Expanded(flex: 1, child: aside),
                ],
              );
            }
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [picker, const SizedBox(height: 16), aside],
            );
          }),
          const SizedBox(height: 24),
          Text(state.t('home.browseTitle'), style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 10),
          for (final cuisine in _cuisines) ...[
            _rail(cuisine, state, tokens),
            const SizedBox(height: 12),
          ],
          if (_statsDishes != null) ...[
            const SizedBox(height: 12),
            _statsStrip(state, tokens),
          ],
          if (_popular.isNotEmpty) ...[
            const SizedBox(height: 24),
            _popularRow(state, tokens),
          ],
          const SizedBox(height: 24),
          Text(state.t('home.howTitle').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
          const SizedBox(height: 8),
          Text('1. ${state.t('home.how1')}\n2. ${state.t('home.how2')}\n3. ${state.t('home.how3')}', style: TextStyle(fontSize: 13, height: 1.6, color: tokens.dim)),
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              BoardButton(label: state.t('home.closingBoard'), onPressed: () => Navigator.pushNamed(context, '/dishes')),
              if (state.isSignedIn)
                BoardButton(label: state.t('home.closingCta'), onPressed: () => Navigator.pushNamed(context, '/cookbook')),
            ],
          ),
        ],
      ),
    );
  }

  Widget _rail(String cuisine, AppState state, BoardTokens tokens) {
    final rows = (_rails[cuisine] ?? const <DishPreview>[]).take(3).toList();
    final count = _cuisineCounts[cuisine];
    return BoardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  state.t(_cuisineKeys[cuisine] ?? cuisine),
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: tokens.ink),
                ),
              ),
              if (count != null) ...[
                Text(state.t('home.dishCount', {'n': '$count'}), style: TextStyle(fontSize: 12, color: tokens.dim)),
                const SizedBox(width: 8),
              ],
              BoardButton(
                dense: true,
                label: state.t('home.browseSeeAll'),
                onPressed: () => Navigator.pushNamed(context, '/dishes?cuisine=$cuisine'),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (rows.isEmpty)
            Text(state.t('common.emptyTitle'), style: TextStyle(fontSize: 13, color: tokens.dim))
          else
            SizedBox(
              height: 150,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: rows.length,
                separatorBuilder: (context, index) => const SizedBox(width: 10),
                itemBuilder: (context, index) => _railCard(rows[index], state, tokens),
              ),
            ),
        ],
      ),
    );
  }

  Widget _railCard(DishPreview row, AppState state, BoardTokens tokens) {
    final api = AppScope.of(context).api;
    return SizedBox(
      width: 160,
      child: InkWell(
        onTap: () => Navigator.pushNamed(context, '/dish', arguments: {'dish_id': row.id}),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            BoardImage(
              url: api.thumbUrl(row.image, 320),
              fallback: api.imageUrl(row.image),
              width: 160,
              height: 96,
            ),
            const SizedBox(height: 6),
            Text(
              row.label(state.locale),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tokens.ink),
            ),
          ],
        ),
      ),
    );
  }

  Widget _statsStrip(AppState state, BoardTokens tokens) {
    Widget item(int value, String label) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('$value', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800, height: 1, color: tokens.ink)),
          Text(label.toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
        ],
      );
    }

    return BoardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t('home.statsTitle').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 32,
            runSpacing: 12,
            children: [
              item(_statsDishes!, state.t('home.statsDishes')),
              item(_statsIngredients!, state.t('home.statsIngredients')),
              item(_statsCuisines!, state.t('home.statsCuisines')),
            ],
          ),
        ],
      ),
    );
  }

  Widget _popularRow(AppState state, BoardTokens tokens) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(state.t('home.popularTitle'), style: Theme.of(context).textTheme.titleMedium)),
            Text(state.t('home.popularNote').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
          ],
        ),
        const SizedBox(height: 8),
        BoardCard(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (var index = 0; index < _popular.length; index++)
                InkWell(
                  onTap: () => Navigator.pushNamed(context, '/dish', arguments: {'dish_id': _popular[index].id}),
                  child: Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(border: Border(bottom: BorderSide(color: tokens.line))),
                    child: Row(
                      children: [
                        Text('${index + 1}', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: tokens.dim)),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _popular[index].label(state.locale),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: tokens.ink),
                              ),
                              Text(
                                state.t('home.votes', {'n': '${_popular[index].points}'}),
                                style: TextStyle(fontSize: 12, color: tokens.dim),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _stateLine(String text) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Text(text, style: TextStyle(fontSize: 13, color: Theme.of(context).textTheme.bodySmall?.color)),
    );
  }
}
