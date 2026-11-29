"""Import confirmed Bakbookim purchases from a Google Takeout ZIP.

Requires beautifulsoup4. Dry run by default. Prices are line totals, matching
the app's spending calculation. Quantities count ordered units (including packs).
Remaining stock is deliberately unknown. No receipt/action links are followed.
"""
import argparse
from collections import Counter
from datetime import timezone
from decimal import Decimal
from email import policy
from email.header import decode_header, make_header
from email.parser import BytesParser
from email.utils import parsedate_to_datetime
import hashlib
import json
import mailbox
from pathlib import Path
import re
import tempfile
from urllib.request import Request, urlopen
import zipfile

from bs4 import BeautifulSoup


def clean(value):
    return re.sub(r'\s+', ' ', value).strip()


def money(value):
    match = re.search(r'([\d,]+\.\d{2})\s*₪', value)
    return Decimal(match[1].replace(',', '')) if match else None


def project_key(value):
    value = value.replace('אפריל', 'אפר').replace('ינואר', 'ינו')
    match = re.search(r'(ינו|פבר|מרץ|אפר|מאי|יוני|יולי|אוג|ספט|אוק|נוב|דצמ)[\s\x27׳]*(\d+)', value)
    if not match:
        return None
    number = match[2]
    if len(number) >= 3 and number[-2:] in ('25', '26'):
        number = number[:-2]
    return match[1] + number


def read_messages(archive):
    result = []
    with zipfile.ZipFile(archive) as z, tempfile.TemporaryDirectory() as tmp:
        for filename in z.namelist():
            if not filename.lower().endswith('.mbox'):
                continue
            path = Path(tmp) / 'mail.mbox'
            path.write_bytes(z.read(filename))
            for msg in mailbox.mbox(path, factory=lambda f: BytesParser(policy=policy.default).parse(f)):
                parts = [p for p in msg.walk() if p.get_content_type() == 'text/html']
                parts = parts or [p for p in msg.walk() if p.get_content_type() == 'text/plain']
                body = '\n'.join(p.get_content() for p in parts)
                soup = BeautifulSoup(body, 'html.parser')
                result.append(dict(subject=str(make_header(decode_header(str(msg['Subject'] or '')))),
                                   date=parsedate_to_datetime(msg['Date']).astimezone(timezone.utc).isoformat(),
                                   messageId=str(msg['Message-ID'] or ''), soup=soup,
                                   text=soup.get_text(' ', strip=True)))
    return result


def classify(name):
    if re.search(r'כרטיס|סדנ|פסטיבל|קוקטייל|קולינס|סיידר|קראביס|בירת|שוזו|אומשו|ליקר|שני ביטויים', name):
        return 'Other'
    if re.search(r'ויסקי|וויסקי|גלנ|גלן|אקאשי|קאנטקי|אייריש|דרינק ביי', name):
        return 'Whisky'
    if re.search(r"ג[׳']ין|ג[׳']ינאטו", name):
        return 'Gin'
    if re.search(r'קוניאק|ברנדי|ארמאניאק|XO', name):
        return 'Brandy'
    if 'רום' in name:
        return 'Rum'
    return 'Wine'


def parse(messages):
    orders = {}
    ignored_carts = []
    for msg in messages:
        subject, soup = msg['subject'], msg['soup']
        match = re.fullmatch(r'הזמנת #(\d+) בוצעה!', subject) or re.fullmatch(r'Order #(\d+) confirmed', subject)
        items, totals = [], {}
        if match:
            number = match[1]
            for row in soup.select('.order-list__item'):
                title = row.select_one('.order-list__item-title')
                title = clean(title.get_text(' ', strip=True))
                item = re.fullmatch(r'(.+?)\s*×\s*(\d+)', title)
                if not item:
                    raise ValueError(f'Cannot parse order {number}: {title}')
                price_el = row.select_one('.order-list__item-price')
                price = money(price_el.get_text(' ', strip=True)) if price_el else None
                if price is None:
                    raise ValueError(f'Missing line price in order {number}: {title}')
                variant = row.select_one('.order-list__item-variant')
                image = row.select_one('.order-list__product-image')
                items.append(dict(title=item[1], quantity=int(item[2]), price=float(price),
                                  variant=clean(variant.get_text()) if variant else '',
                                  picture=image.get('src') if image else None))
            for row in soup.select('.subtotal-line'):
                label = row.select_one('.subtotal-line__title')
                value = row.select_one('.subtotal-line__value')
                if label and value:
                    amount = money(value.get_text(' ', strip=True))
                    if amount is not None:
                        totals[clean(label.get_text())] = float(amount)
            if not items:
                raise ValueError(f'Empty confirmed order {number}')
            line_sum = sum(Decimal(str(i['price'])) for i in items)
            if 'Subtotal' in totals and abs(line_sum - Decimal(str(totals['Subtotal']))) > Decimal('.01'):
                raise ValueError(f'Order {number} line totals do not match subtotal')
        elif 'ווהו! הזמנה חדשה' in subject:
            number = re.search(r'מספר ההזמנה שלך הוא (\d+)', msg['text'])[1]
            section = soup.get_text('\n', strip=True).split('ואלו הפריטים שהזמנת:')[1].split('ביקשת שההזמנה')[0]
            for line in section.strip().splitlines():
                if line.startswith('🎟'):
                    break
                item = re.fullmatch(r'(\d+)\s+(.+)', clean(line))
                if item:
                    items.append(dict(title=item[2], quantity=int(item[1]), price=None, variant='', picture=None))
                elif items and 'חשוב לדעת' in line:
                    break
                else:
                    raise ValueError(f'Unrecognized item in order {number}: {line}')
            if not items:
                raise ValueError(f'Empty confirmed order {number}')
        else:
            if subject == 'Complete your Purchase':
                ignored_carts.append(msg['messageId'])
            continue
        order = dict(number=number, date=msg['date'], messageId=msg['messageId'], items=items, totals=totals)
        if number in orders and orders[number]['items'] != items:
            raise ValueError(f'Conflicting confirmations for order {number}')
        orders.setdefault(number, order)

    unresolved, related = [], {n: [] for n in orders}
    for msg in messages:
        if 'בוצעה!' in msg['subject'] or 'ווהו! הזמנה חדשה' in msg['subject'] or re.fullmatch(r'Order #\d+ confirmed', msg['subject']):
            continue
        ids = set(re.findall(r'(?:הזמנה[: ]*#?|מספר\s+)(\d{4,})', msg['text'] + ' ' + msg['subject']))
        linked = ids.intersection(orders)
        # Old notices have project codes but no order ID. Link the latest earlier
        # confirmation for that code only, within 400 days.
        key = project_key(msg['subject'])
        if not linked and key and re.search(r'הגיע|הזמנת|פרוייקט|פרויקט', msg['subject']):
            candidates = [o for o in orders.values() if o['date'] <= msg['date']
                          and any(project_key(i['title']) == key for i in o['items'])
                          and (parsedate_to_datetime_safe(msg['date']) - parsedate_to_datetime_safe(o['date'])).days <= 400]
            if candidates:
                linked = {max(candidates, key=lambda o: o['date'])['number']}
        # An explicit shortage naming a product is evidence for that purchase.
        if 'חוסרים בהזמנתך' in msg['text']:
            for number, order in orders.items():
                if any(i['title'].split(' - ', 1)[-1] in msg['text'] for i in order['items']):
                    linked.add(number)
        for number in linked:
            related[number].append(msg)
        if not linked and msg['subject'] != 'Complete your Purchase':
            unresolved.append(dict(subject=msg['subject'], date=msg['date'], messageId=msg['messageId'],
                                   note=msg['text'] if ('החלפת מוצר' in msg['subject'] or 'תודה רבה' not in msg['subject']) else 'Receipt link only; no embedded purchase lines.'))

    products = []
    for order in orders.values():
        for index, item in enumerate(order['items']):
            title = item['title']
            prefix = re.match(r'^((?:ינו|פבר|מרץ|אפר|מאי|יוני|יולי|אוג|ספט|אוק|נוב|דצמ)[^-]*?)\s*-\s*(.+)$', title)
            project, name = (clean(prefix[1]), clean(prefix[2])) if prefix else ('', title)
            if item['variant'] and item['variant'] != 'Default':
                name += ' — ' + item['variant']
            marker = 'takeout:bakbookim:' + order['number'] + ':' + str(index)
            notes = [f"הזמנת בקבוקים #{order['number']}", f"תאריך רכישה: {order['date'][:10]}",
                     f"פריט במקור: {title}", f"כמות שנרכשה: {item['quantity']} יחידות/מארזים כפי שהוזמנו.",
                     'המלאי שנותר אינו ידוע מהודעות הדואר.']
            if item['price'] is None:
                notes.append('המחיר לא נכלל באישור ההזמנה; לא הוערך.')
            else:
                notes += [f"מחיר כולל לשורה: ₪{item['price']:.2f}",
                          f"מחיר ליחידה/מארז: ₪{item['price'] / item['quantity']:.2f}"]
            if 'Shipping' in order['totals']:
                notes.append(f"דמי משלוח להזמנה כולה: ₪{order['totals']['Shipping']:.2f} (לא נכללו במחיר הפריט).")
            events = sorted(related[order['number']], key=lambda x: x['date'])
            collected = any('✅ אישור איסוף' in e['subject'] for e in events)
            tags = ['ייבוא Takeout', 'בקבוקים', f"הזמנה {order['number']}", marker]
            if project:
                tags.append(project)
            tags.append('נאסף — מאושר במייל' if collected else 'איסוף לא אושר במייל')
            for event in events:
                notes.append(event['date'][:10] + ': ' + event['subject'])
                if 'חוסרים בהזמנתך' in event['text'] or 'החלפת מוצר' in event['subject']:
                    notes.append(event['text'])
            notes.append('מקור: ' + order['messageId'])
            product = dict(name=name, description='\n'.join(notes), bought=True,
                           quantityBought=item['quantity'], dateOfPurchase=order['date'],
                           type=classify(name), pickupStatus=collected, tags=tags)
            if item['price'] is not None:
                product['price'] = item['price']
            if item['picture']:
                product['picture'] = item['picture']
            if product['type'] == 'Wine':
                if re.search(r'רוזה|רוזאטו|רוסאדו|רוז׳', name):
                    product['wineType'] = 'Rosé'
                elif 'לבן' in name:
                    product['wineType'] = 'White'
                elif 'אדום' in name:
                    product['wineType'] = 'Red'
            if 'כשר' in name:
                product['kosher'] = True
            products.append(product)
    counts = Counter(p['name'] for p in products)
    for p in products:
        if counts[p['name']] > 1:
            p['name'] += ' — #' + p['tags'][2].split()[-1]
    if len({p['name'] for p in products}) != len(products):
        raise ValueError('Duplicate names remain')
    return dict(messages=len(messages), orders=list(orders.values()), products=products,
                ignoredAbandonedCarts=len(ignored_carts), unmatchedMessages=unresolved)


def parsedate_to_datetime_safe(value):
    from datetime import datetime
    return datetime.fromisoformat(value)


def api(base, path, token, data=None):
    headers = {'Authorization': 'Bearer ' + token}
    if data is not None:
        headers['Content-Type'] = 'application/json'
    req = Request(base + path, data=json.dumps(data).encode() if data is not None else None, headers=headers)
    with urlopen(req, timeout=30) as response:
        return json.load(response)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--api', default='http://localhost:5001/api')
    parser.add_argument('--session', type=Path, help='Login JSON containing token; required with --apply')
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    report = parse(read_messages(args.archive))
    report['archiveSha256'] = hashlib.sha256(args.archive.read_bytes()).hexdigest()
    args.output.mkdir(parents=True, exist_ok=True)
    (args.output / 'purchase-import.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps(dict(messages=report['messages'], orders=len(report['orders']),
                         purchaseLines=len(report['products']), orderedUnits=sum(p['quantityBought'] for p in report['products']),
                         knownProductSpend=round(sum(p.get('price', 0) for p in report['products']), 2),
                         unknownPriceLines=sum('price' not in p for p in report['products']),
                         ignoredCarts=report['ignoredAbandonedCarts'], unmatchedMessages=len(report['unmatchedMessages']))))
    if not args.apply:
        return
    if not args.session:
        parser.error('--apply requires --session')
    token = json.loads(args.session.read_text())['token']
    account = api(args.api, '/auth/me', token)
    if account.get('username') != 'admin':
        raise ValueError('This import is intended for the local admin account')
    existing = api(args.api, '/products', token)['products']
    backup = args.output / 'products-before-import.json'
    if not backup.exists():
        backup.write_text(json.dumps(existing, ensure_ascii=False, indent=2))
    markers = {tag for p in existing for tag in p.get('tags', []) if tag.startswith('takeout:bakbookim:')}
    markers.update(p['importMetadata']['id'] for p in existing if p.get('importMetadata', {}).get('id'))
    names = {p['name'] for p in existing}
    pending = [p for p in report['products'] if next(t for t in p['tags'] if t.startswith('takeout:')) not in markers]
    if any(p['name'] in names for p in pending):
        raise ValueError('Existing product name collision; refusing to overwrite')
    created = []
    for product in pending:
        marker = next(t for t in product['tags'] if t.startswith('takeout:'))
        payload = {**product, 'description': '', 'tags': [],
                   'importMetadata': {'id': marker, 'notes': product['description'], 'tags': product['tags']}}
        saved = api(args.api, '/products', token, payload)
        if saved.get('quantityBought') != product['quantityBought']:
            raise ValueError('Backend did not preserve quantityBought; rebuild backend first')
        created.append(saved['_id'])
    actual = api(args.api, '/products', token)['products']
    by_marker = {t: p for p in actual for t in p.get('tags', []) if t.startswith('takeout:bakbookim:')}
    by_marker.update({p['importMetadata']['id']: p for p in actual if p.get('importMetadata', {}).get('id')})
    for expected in report['products']:
        marker = next(t for t in expected['tags'] if t.startswith('takeout:'))
        saved = by_marker[marker]
        # Subsequent enrichment and personal edits may change descriptive fields
        # or fill absent prices. The stable import ID prevents duplicate inserts.
        for key in ('name', 'quantityBought'):
            if saved.get(key) != expected.get(key):
                raise ValueError(f'Import verification failed: {marker} {key}')
    result = dict(created=len(created), skipped=len(report['products']) - len(created), verified=len(report['products']), createdIds=created)
    (args.output / 'import-result.json').write_text(json.dumps(result, indent=2))
    print(json.dumps({k: v for k, v in result.items() if k != 'createdIds'}))


if __name__ == '__main__':
    main()
