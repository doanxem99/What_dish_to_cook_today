import 'package:flutter/material.dart';

import '../ai/ai_api.dart';
import '../ai/ai_models.dart';
import '../shell/app_shell.dart';
import '../state/app_state.dart';
import '../theme/tokens.dart';
import '../widgets/board_card.dart';

///Saved and cooked dishes from the user's own event history.
class CookbookScreen extends StatefulWidget {
  const CookbookScreen({super.key});

  @override
  State<CookbookScreen> createState() => _CookbookScreenState();
}

class _CookbookScreenState extends State<CookbookScreen> {
  List<AiEventRow> _saved = const [];
  List<AiEventRow> _cooked = const [];
  bool _loading = false;
  bool _failed = false;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final state = AppScope.of(context);
    if (_started || !state.isSignedIn) {
      return;
    }
    _started = true;
    _load();
  }

  ///One row per dish: the newest event wins, so a dish cooked many times shows once.
  List<AiEventRow> _newestPerDish(List<AiEventRow> rows) {
    final newest = <String, AiEventRow>{};
    for (final row in rows) {
      if (row.targetId.isEmpty) {
        continue;
      }
      final current = newest[row.targetId];
      if (current == null || row.createdAt.compareTo(current.createdAt) > 0) {
        newest[row.targetId] = row;
      }
    }
    final list = newest.values.toList()..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return list;
  }

  Future<void> _load() async {
    final state = AppScope.of(context);
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final api = AiApi(state.api);
      final saved = await api.listEvents(1, type: 'dish_saved', pageSize: 100);
      final cooked = await api.listEvents(1, type: 'dish_cooked', pageSize: 100);
      if (!mounted) {
        return;
      }
      setState(() {
        _saved = _newestPerDish(saved.rows);
        _cooked = _newestPerDish(cooked.rows);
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

  ///Opening a dish and coming back must show a save made there, so reload after the push.
  Future<void> _openDish(AiEventRow row) async {
    await Navigator.pushNamed(context, '/dish', arguments: {'dish_id': row.targetId});
    if (mounted) {
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final tokens = BoardTokens.of(state.isLight);
    return AppShell(
      active: '/cookbook',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t('cookbook.title'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 6),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 620),
            child: Text(state.t('cookbook.subtitle'), style: TextStyle(fontSize: 14, color: tokens.dim)),
          ),
          const SizedBox(height: 16),
          if (!state.isSignedIn)
            BoardCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(state.t('cookbook.signInTitle').toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
                  const SizedBox(height: 8),
                  Text(state.t('cookbook.signInBody'), style: TextStyle(fontSize: 13, color: tokens.ink)),
                  const SizedBox(height: 12),
                  BoardButton(
                    key: const ValueKey('cookbook-signin'),
                    label: state.t('nav.signIn'),
                    primary: true,
                    onPressed: () => Navigator.pushNamed(context, '/signin'),
                  ),
                ],
              ),
            )
          else if (_loading)
            Text(state.t('common.loading'), style: TextStyle(fontSize: 13, color: tokens.dim))
          else if (_failed)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(state.t('cookbook.loadError'), style: TextStyle(fontSize: 13, color: tokens.dim)),
                const SizedBox(height: 8),
                BoardButton(label: state.t('common.retry'), onPressed: _load),
              ],
            )
          else ...[
            _section(state, tokens, 'cookbook.savedTitle', 'cookbook.savedEmpty', _saved),
            const SizedBox(height: 12),
            _section(state, tokens, 'cookbook.cookedTitle', 'cookbook.cookedEmpty', _cooked),
          ],
        ],
      ),
    );
  }

  Widget _section(AppState state, BoardTokens tokens, String titleKey, String emptyKey, List<AiEventRow> rows) {
    return BoardCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(state.t(titleKey).toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 0.8, color: tokens.dim)),
          const SizedBox(height: 8),
          if (rows.isEmpty)
            Text(state.t(emptyKey), style: TextStyle(fontSize: 13, color: tokens.dim))
          else
            for (final row in rows)
              InkWell(
                key: ValueKey('cookbook-${row.type}-${row.targetId}'),
                onTap: row.canNavigate ? () => _openDish(row) : null,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  child: Text(
                    row.label(state.locale),
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: tokens.ink),
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
