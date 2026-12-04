import 'package:flutter/material.dart';

import '../api/models.dart';
import '../shell/app_shell.dart';
import '../state/app_state.dart';
import '../theme/tokens.dart';
import '../widgets/board_card.dart';
import '../widgets/dish_filter_sheet.dart';

const _cuisineKeys = {
  'vietnamese': 'dishes.cuisineVietnamese',
  'chinese': 'dishes.cuisineChinese',
  'thai': 'dishes.cuisineThai',
  'korean': 'dishes.cuisineKorean',
  'japanese': 'dishes.cuisineJapanese',
};

///Five cuisine cards: the count from the stats route and three sample dishes
///per cuisine from the selection route.
class CuisinesScreen extends StatefulWidget {
  const CuisinesScreen({super.key});

  @override
  State<CuisinesScreen> createState() => _CuisinesScreenState();
}

class _CuisinesScreenState extends State<CuisinesScreen> {
  Map<String, int> _counts = const {};
  Map<String, List<DishPreview>> _rails = const {};
  bool _loading = true;
  bool _failed = false;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) {
      return;
    }
    _started = true;
    _load();
  }

  Future<void> _load() async {
    final state = AppScope.of(context);
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final stats = await state.api.getJson('/api/catalog/stats');
      final counts = <String, int>{};
      if (stats is Map && stats['cuisines'] is List) {
        for (final row in stats['cuisines'] as List) {
          if (row is Map) {
            final cuisine = '${row['cuisine'] ?? ''}';
            final count = row['count'];
            if (cuisine.isNotEmpty && count is num) {
              counts[cuisine] = count.toInt();
            }
          }
        }
      }
      final rails = <String, List<DishPreview>>{};
      await Future.wait(DishFilters.cuisines.map((cuisine) async {
        try {
          final rows = await state.api.getJson('/api/dish/selection/?cuisine=$cuisine&sort=name');
          rails[cuisine] = DishPreview.listFromJson(rows);
        } catch (_) {
          rails[cuisine] = const <DishPreview>[];
        }
      }));
      if (!mounted) {
        return;
      }
      setState(() {
        _counts = counts;
        _rails = rails;
      });
    } catch (_) {
      if (mounted) {
        setState(() => _failed = true);
      }
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final tokens = BoardTokens.of(state.isLight);
    return AppShell(
      active: '/cuisines',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t('cuisines.title'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 6),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620),
            child: Text(state.t('cuisines.subtitle'), style: TextStyle(fontSize: 14, color: tokens.dim)),
          ),
          const SizedBox(height: 16),
          if (_loading)
            Text(state.t('common.loading'), style: TextStyle(fontSize: 13, color: tokens.dim))
          else if (_failed)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(state.t('common.errorBody'), style: TextStyle(fontSize: 13, color: tokens.dim)),
                const SizedBox(height: 8),
                BoardButton(label: state.t('common.retry'), onPressed: _load),
              ],
            )
          else
            for (final cuisine in DishFilters.cuisines) ...[
              _cuisineCard(cuisine, state, tokens),
              const SizedBox(height: 12),
            ],
        ],
      ),
    );
  }

  Widget _cuisineCard(String cuisine, AppState state, BoardTokens tokens) {
    final rows = (_rails[cuisine] ?? const <DishPreview>[]).take(3).toList();
    final count = _counts[cuisine];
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
          const SizedBox(height: 8),
          if (rows.isEmpty)
            Text(state.t('common.emptyTitle'), style: TextStyle(fontSize: 13, color: tokens.dim))
          else
            for (final row in rows)
              InkWell(
                onTap: () => Navigator.pushNamed(context, '/dish', arguments: {'dish_id': row.id}),
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Row(
                    children: [
                      BoardImage(
                        url: state.api.thumbUrl(row.image, 160),
                        fallback: state.api.imageUrl(row.image),
                        width: 56,
                        height: 40,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          row.label(state.locale),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tokens.ink),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
