import json
import time
import urllib.request
from datetime import datetime
from pathlib import Path

EDUPAGE_HEADERS = {
    'Content-Type': 'application/json; charset=UTF-8',
    'Accept': 'application/json, text/javascript, */*; q=0.01',
    'Accept-Language': 'en-US,en;q=0.9',
    'Connection': 'close',
    'Origin': 'https://kptmipoh.edupage.org',
    'Referer': 'https://kptmipoh.edupage.org/timetable/',
    'X-Requested-With': 'XMLHttpRequest',
    'User-Agent': (
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) '
        'AppleWebKit/537.36 (KHTML, like Gecko) '
        'Chrome/120.0.0.0 Safari/537.36'
    ),
}

DAY_ORDER = {
    'Monday': 0,
    'Tuesday': 1,
    'Wednesday': 2,
    'Thursday': 3,
    'Friday': 4,
    'Saturday': 5,
    'Sunday': 6,
}


def post_json(url: str, payload: dict, retries: int = 2, timeout: int = 30) -> dict:
    body = json.dumps(payload).encode('utf-8')
    last_error: Exception | None = None

    for attempt in range(retries + 1):
        req = urllib.request.Request(url, data=body, headers=EDUPAGE_HEADERS)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as res:
                return json.loads(res.read().decode('utf-8'))
        except Exception as exc:
            last_error = exc
            if attempt < retries:
                time.sleep(1.0)

    if last_error is not None:
        raise last_error
    raise RuntimeError('Failed to fetch JSON from EduPage')


def normalize_time(value: str | None) -> str:
    if not value or not isinstance(value, str):
        return ''
    parts = value.split(':')
    hour = int(parts[0])
    minute = int(parts[1]) if len(parts) > 1 else 0
    if 1 <= hour <= 7:
        hour += 12
    return f'{hour:02d}:{minute:02d}'


def parse_timetable(raw_data: dict) -> dict:
    table_list = raw_data.get('r', {}).get('dbiAccessorRes', {}).get('tables', [])
    tables = {t['id']: t.get('data_rows', []) for t in table_list if 'id' in t}

    def map_by_id(rows: list) -> dict:
        return {str(item['id']): item for item in rows if isinstance(item, dict) and 'id' in item}

    periods = map_by_id(tables.get('periods', []))
    periods_by_num = {
        str(p['period']): p
        for p in tables.get('periods', [])
        if isinstance(p, dict) and p.get('period') is not None
    }
    days = map_by_id(tables.get('days', []))
    classes = map_by_id(tables.get('classes', []))
    teachers = map_by_id(tables.get('teachers', []))
    subjects = map_by_id(tables.get('subjects', []))
    classrooms = map_by_id(tables.get('classrooms', []))
    lessons = map_by_id(tables.get('lessons', []))
    cards = tables.get('cards', [])

    teacher_slots: dict[str, list] = {}
    class_slots: dict[str, list] = {}
    room_slots: dict[str, list] = {}

    for card in cards:
        lesson_id = str(card.get('lessonid') or '')
        lesson = lessons.get(lesson_id)
        if not lesson:
            continue

        subject_id = str(lesson.get('subjectid') or '')
        subject = subjects.get(subject_id, {})
        subject_name = str(subject.get('name') or subject.get('short') or 'Unknown').strip()

        teacher_names = []
        for tid in lesson.get('teacherids') or []:
            t = teachers.get(str(tid))
            if t and t.get('short'):
                clean_t = str(t['short']).strip()
                if clean_t:
                    teacher_names.append(clean_t)

        class_names = []
        for cid in lesson.get('classids') or []:
            c = classes.get(str(cid))
            if c and c.get('name'):
                clean_c = str(c['name']).strip()
                if clean_c:
                    class_names.append(clean_c)

        raw_period = card.get('period')
        if raw_period is None or str(raw_period).strip() == '':
            continue

        start_period_num = int(str(raw_period))
        duration = int(lesson.get('durationperiods') or 1)
        end_period_num = start_period_num + duration - 1

        start_period = periods_by_num.get(str(start_period_num)) or periods.get(str(raw_period), {})
        end_period = periods_by_num.get(str(end_period_num)) or start_period

        time_start = normalize_time(start_period.get('starttime'))
        time_end = normalize_time(end_period.get('endtime'))
        period_label = str(start_period_num) if duration == 1 else f'{start_period_num}-{end_period_num}'

        days_mask = str(card.get('days') or '00000')
        for day_idx, bit in enumerate(days_mask):
            if bit == '1' and str(day_idx) in days:
                day_name = str(days[str(day_idx)].get('name') or '').strip()

                room_names = []
                for rid in card.get('classroomids') or []:
                    r = classrooms.get(str(rid))
                    if r and r.get('name'):
                        clean_r = str(r['name']).strip()
                        if clean_r:
                            room_names.append(clean_r)

                slot = {
                    'day': day_name,
                    'period': period_label,
                    'time': time_start,
                    'timeEnd': time_end,
                    'subject': subject_name,
                    'teacher': ', '.join(teacher_names),
                    'class': ', '.join(class_names),
                    'classroom': ', '.join(room_names),
                }

                for tname in teacher_names:
                    teacher_slots.setdefault(tname, []).append(slot)
                for cname in class_names:
                    class_slots.setdefault(cname, []).append(slot)
                for rname in room_names:
                    room_slots.setdefault(rname, []).append(slot)

    def sort_slot_list(slot_list: list) -> list:
        return sorted(slot_list, key=lambda s: (DAY_ORDER.get(s['day'], 99), s['time']))

    teacher_list = [
        {
            'id': str(t['id']),
            'name': str(t['short']).strip(),
            'slots': sort_slot_list(teacher_slots.get(str(t['short']).strip(), [])),
        }
        for t in teachers.values()
        if not t.get('cb_hidden', False)
        and isinstance(t.get('short'), str)
        and str(t['short']).strip() in teacher_slots
    ]
    teacher_list.sort(key=lambda t: t['name'])

    class_list = [
        {
            'id': str(c['id']),
            'name': str(c['name']).strip(),
            'short': str(c.get('short') or c['name']).strip(),
            'slots': sort_slot_list(class_slots.get(str(c['name']).strip(), [])),
        }
        for c in classes.values()
        if isinstance(c.get('name'), str)
        and str(c['name']).strip() in class_slots
    ]
    class_list.sort(key=lambda c: c['name'])

    room_list = [
        {
            'id': str(r['id']),
            'name': str(r['name']).strip(),
            'slots': sort_slot_list(room_slots.get(str(r['name']).strip(), [])),
        }
        for r in classrooms.values()
        if isinstance(r.get('name'), str) and str(r['name']).strip()
    ]
    room_list.sort(key=lambda r: r['name'])

    return {
        'teachers': teacher_list,
        'classes': class_list,
        'rooms': room_list,
        'totalSlots': sum(len(v) for v in class_slots.values()),
        'scrapedAt': datetime.now().isoformat(),
    }


def resolve_active_timetable(tt_data: dict, fallback_num: str = '36') -> tuple[str, str]:
    reg = tt_data.get('r', {}).get('regular', {})
    default_num = str(reg.get('default_num') or '').strip()
    timetables = reg.get('timetables') or []

    if default_num:
        matched = next((t for t in timetables if str(t.get('tt_num', '')).strip() == default_num), None)
        return default_num, str((matched or {}).get('text') or '').strip()

    visible = [t for t in timetables if not t.get('hidden') and t.get('tt_num')]
    pool = visible if visible else [t for t in timetables if t.get('tt_num')]
    pool.sort(
        key=lambda t: (
            str(t.get('datefrom') or ''),
            int(str(t.get('tt_num') or '0')) if str(t.get('tt_num') or '').isdigit() else 0,
        ),
        reverse=True,
    )
    if pool:
        return str(pool[0]['tt_num']).strip(), str(pool[0].get('text') or '').strip()

    return fallback_num, ''


def update_all() -> None:
    year = datetime.now().year
    backend_dir = Path(__file__).parent
    root_dir = backend_dir.parent
    src_json = root_dir / 'src' / 'data' / 'timetable.json'

    fallback_num = '36'
    if src_json.exists():
        try:
            existing = json.loads(src_json.read_text(encoding='utf-8'))
            if existing.get('ttNum'):
                fallback_num = str(existing['ttNum']).strip()
        except Exception:
            pass

    print(f'1. Fetching TTViewer data for year {year}...')
    try:
        tt_data = post_json(
            'https://kptmipoh.edupage.org/timetable/server/ttviewer.js?__func=getTTViewerData',
            {'__args': [None, year], '__gsh': '00000000'},
            retries=1,
            timeout=20,
        )
        default_num, tt_text = resolve_active_timetable(tt_data, fallback_num)
    except Exception as viewer_err:
        print(f'Warning fetching TTViewer ({viewer_err}); falling back to tt #{fallback_num}...')
        default_num, tt_text = fallback_num, ''

    print(f'Active timetable number: {default_num} ({tt_text or "no label"})')

    print(f'2. Fetching regulartt data for tt #{default_num}...')
    raw_file = backend_dir / 'data' / 'raw_edupage.json'
    raw_file.parent.mkdir(parents=True, exist_ok=True)

    try:
        raw_data = post_json(
            'https://kptmipoh.edupage.org/timetable/server/regulartt.js?__func=regularttGetData',
            {'__args': [None, str(default_num)], '__gsh': '00000000'},
            retries=1,
            timeout=30,
        )
        print(f'3. Saving raw data to {raw_file}...')
        with open(raw_file, 'w', encoding='utf-8') as f:
            json.dump(raw_data, f, ensure_ascii=False)
    except Exception as fetch_err:
        print(f'Warning fetching live regulartt: {fetch_err}')
        if raw_file.exists():
            print(f'3. Using cached raw data from {raw_file}...')
            with open(raw_file, 'r', encoding='utf-8') as f:
                raw_data = json.load(f)
        else:
            raise

    print('4. Parsing timetable...')
    parsed = parse_timetable(raw_data)
    parsed['ttNum'] = str(default_num)
    if tt_text:
        parsed['ttText'] = tt_text

    num_teachers = len(parsed['teachers'])
    num_classes = len(parsed['classes'])
    num_rooms = len(parsed['rooms'])
    total_slots = parsed['totalSlots']
    if total_slots <= 0 or num_teachers == 0:
        raise RuntimeError(
            f'Parsed EduPage timetable #{default_num} is empty '
            f'({num_teachers} teachers, {total_slots} slots).'
        )

    print(f'Found: {num_teachers} teachers, {num_classes} classes, {num_rooms} rooms, {total_slots} total slots.')

    backend_json = backend_dir / 'data' / 'timetable.json'
    src_json = root_dir / 'src' / 'data' / 'timetable.json'
    prev_json = root_dir / 'src' / 'data' / 'timetable_previous.json'
    semesters_json = root_dir / 'src' / 'data' / 'semesters.json'

    if src_json.exists() and not prev_json.exists():
        print(f'Backing up old timetable to {prev_json}...')
        with open(src_json, 'r', encoding='utf-8') as f_in, open(prev_json, 'w', encoding='utf-8') as f_out:
            f_out.write(f_in.read())

    print(f'5. Writing to {backend_json}...')
    with open(backend_json, 'w', encoding='utf-8') as f:
        json.dump(parsed, f, ensure_ascii=False, indent=2)

    print(f'6. Writing to {src_json}...')
    with open(src_json, 'w', encoding='utf-8') as f:
        json.dump(parsed, f, ensure_ascii=False, indent=2)

    if semesters_json.exists():
        with open(semesters_json, 'r', encoding='utf-8') as f:
            sem_cfg = json.load(f)
        for sem in sem_cfg.get('semesters', []):
            if sem.get('id') == 'current':
                sem['updatedAt'] = parsed['scrapedAt']
        with open(semesters_json, 'w', encoding='utf-8') as f:
            json.dump(sem_cfg, f, ensure_ascii=False, indent=2)

    print('DONE! Timetable successfully updated.')


if __name__ == '__main__':
    update_all()
