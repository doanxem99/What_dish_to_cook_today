import 'package:flutter/material.dart';

import '../state/app_state.dart';
import '../theme/tokens.dart';
import 'board_card.dart';

///The six board filters, named exactly like the API query.
class DishFilters {
  const DishFilters({
    this.cuisine,
    this.maxTime,
    this.minTime,
    this.cookable = false,
    this.missing,
    this.photo = false,
    this.sort = 'match',
  });

  final String? cuisine;
  final int? maxTime;
  final int? minTime;
  final bool cookable;
  final int? missing;
  final bool photo;
  final String sort;

  static const cuisines = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese'];

  static int? _minutes(String? value) {
    final parsed = int.tryParse(value ?? '');
    return parsed != null && parsed >= 0 ? parsed : null;
  }

  ///Reads the shareable URL query into the same six fields the sheet edits.
  factory DishFilters.fromQuery(Map<String, String> query) {
    final cuisine = query['cuisine'];
    final sort = query['sort'];
    return DishFilters(
      cuisine: cuisines.contains(cuisine) ? cuisine : null,
      maxTime: _minutes(query['max_time']),
      minTime: _minutes(query['min_time']),
      cookable: query['cookable'] == '1' || query['cookable'] == 'true',
      missing: _minutes(query['missing']),
      photo: query['photo'] == '1' || query['photo'] == 'true',
      sort: const ['name', 'quickest', 'match'].contains(sort) ? sort! : 'match',
    );
  }

  String get timeBucket {
    if (minTime == 61) {
      return 'over60';
    }
    if (minTime == 31) {
      return '30to60';
    }
    if (maxTime == 30) {
      return 'under30';
    }
    return '';
  }

  int get activeCount {
    var count = 0;
    if (cuisine != null) count += 1;
    if (maxTime != null || minTime != null) count += 1;
    if (cookable) count += 1;
    if (missing != null) count += 1;
    if (photo) count += 1;
    if (sort != 'match') count += 1;
    return count;
  }

  Map<String, String> toQuery() {
    final query = <String, String>{};
    if (cuisine != null) query['cuisine'] = cuisine!;
    if (maxTime != null) query['max_time'] = '$maxTime';
    if (minTime != null) query['min_time'] = '$minTime';
    if (cookable) query['cookable'] = '1';
    if (missing != null) query['missing'] = '$missing';
    if (photo) query['photo'] = '1';
    if (sort != 'match') query['sort'] = sort;
    return query;
  }
}

///Modal sheet for the board filters. Returns a [DishFilters] on Apply, null on dismiss.
class DishFilterSheet extends StatefulWidget {
  const DishFilterSheet({super.key, required this.filters});

  final DishFilters filters;

  @override
  State<DishFilterSheet> createState() => _DishFilterSheetState();
}

class _DishFilterSheetState extends State<DishFilterSheet> {
  late String? _cuisine = widget.filters.cuisine;
  late String _bucket = widget.filters.timeBucket;
  late bool _cookable = widget.filters.cookable;
  late int? _missing = widget.filters.missing;
  late bool _photo = widget.filters.photo;
  late String _sort = widget.filters.sort;

  DishFilters _result() {
    int? maxTime;
    int? minTime;
    if (_bucket == 'under30') {
      maxTime = 30;
    } else if (_bucket == '30to60') {
      maxTime = 60;
      minTime = 31;
    } else if (_bucket == 'over60') {
      minTime = 61;
    }
    return DishFilters(
      cuisine: _cuisine,
      maxTime: maxTime,
      minTime: minTime,
      cookable: _cookable,
      missing: _missing,
      photo: _photo,
      sort: _sort,
    );
  }

  void _reset() {
    setState(() {
      _cuisine = null;
      _bucket = '';
      _cookable = false;
      _missing = null;
      _photo = false;
      _sort = 'match';
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final tokens = BoardTokens.of(state.isLight);

    Widget label(String key) => Padding(
          padding: const EdgeInsets.only(top: 12, bottom: 6),
          child: Text(key, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: tokens.dim)),
        );

    Widget dropdown<T>(String id, T value, Map<T, String> options, ValueChanged<T?> onChanged) {
      return Container(
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          border: Border.all(color: tokens.line),
          borderRadius: BorderRadius.circular(BoardTokens.radius),
        ),
        child: DropdownButtonHideUnderline(
          child: DropdownButton<T>(
            key: ValueKey(id),
            value: value,
            isExpanded: true,
            isDense: true,
            dropdownColor: tokens.raised,
            style: TextStyle(fontSize: 13, color: tokens.ink),
            items: [
              for (final entry in options.entries)
                DropdownMenuItem<T>(value: entry.key, child: Text(entry.value)),
            ],
            onChanged: onChanged,
          ),
        ),
      );
    }

    Widget toggle(String key, bool value, ValueChanged<bool?> onChanged) {
      return Row(
        children: [
          Checkbox(value: value, onChanged: onChanged),
          Expanded(child: Text(key, style: TextStyle(fontSize: 13, color: tokens.ink))),
        ],
      );
    }

    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(state.t('dishes.filtersTitle'), style: Theme.of(context).textTheme.titleMedium),
            label(state.t('dishes.cuisine')),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final cuisine in DishFilters.cuisines)
                  BoardChip(
                    key: ValueKey('filter-cuisine-$cuisine'),
                    label: state.t('dishes.cuisine${cuisine[0].toUpperCase()}${cuisine.substring(1)}'),
                    active: _cuisine == cuisine,
                    onTap: () => setState(() => _cuisine = _cuisine == cuisine ? null : cuisine),
                  ),
              ],
            ),
            label(state.t('dishes.cookTime')),
            dropdown<String>(
              'filter-time',
              _bucket,
              {
                '': state.t('dishes.timeAny'),
                'under30': state.t('dishes.timeUnder30'),
                '30to60': state.t('dishes.time30to60'),
                'over60': state.t('dishes.timeOver60'),
              },
              (value) => setState(() => _bucket = value ?? ''),
            ),
            const SizedBox(height: 8),
            toggle(state.t('dishes.cookable'), _cookable, (value) => setState(() => _cookable = value ?? false)),
            toggle(state.t('dishes.hasPhoto'), _photo, (value) => setState(() => _photo = value ?? false)),
            label(state.t('dishes.missing')),
            dropdown<String>(
              'filter-missing',
              _missing == null ? '' : '$_missing',
              {
                '': state.t('dishes.missingAny'),
                '0': state.t('dishes.missingZero'),
                '1': state.t('dishes.missingOne'),
                '2': state.t('dishes.missingTwo'),
              },
              (value) => setState(() => _missing = value == null || value.isEmpty ? null : int.parse(value)),
            ),
            label(state.t('dishes.sort')),
            dropdown<String>(
              'filter-sort',
              _sort,
              {
                'match': state.t('dishes.sortMatch'),
                'name': state.t('dishes.sortName'),
                'quickest': state.t('dishes.sortQuickest'),
              },
              (value) => setState(() => _sort = value ?? 'match'),
            ),
            const SizedBox(height: 20),
            Row(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                BoardButton(label: state.t('dishes.reset'), onPressed: _reset),
                const SizedBox(width: 8),
                BoardButton(
                  key: const ValueKey('filter-apply'),
                  label: state.t('dishes.apply'),
                  primary: true,
                  onPressed: () => Navigator.pop(context, _result()),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
