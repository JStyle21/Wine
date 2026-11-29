"""Build a reviewable catalog from cached public sale evidence; never write the DB."""
from pathlib import Path
from collections import defaultdict, Counter
from bs4 import BeautifulSoup
import json,re,hashlib,unicodedata,difflib
ROOT=Path(__file__).resolve().parents[1]/'data/historical-catalog-2026-11-12'
SITE=ROOT/'site'
def text(s):return re.sub(r'\s+',' ',(BeautifulSoup(s, 'html.parser').get_text(' ',strip=True) if s and '<' in s else (s or ''))).strip()
def norm(s):
 s=unicodedata.normalize('NFKD',s.lower());s=''.join(c for c in s if not unicodedata.combining(c));return re.sub(r'[^a-z0-9\u05d0-\u05ea]+',' ',s).strip()
def bottle_name(s):
 s=text(s).strip(' .-*')
 s=re.sub(r'^(?:(?:ינו|פבר|מרץ|אפר|מאי|יוני|יולי|אוג|ספט|אוק|נוב|דצמ)[\d\s\u05f3\x27]*|[a-z]{3,5}\d+)\s*[-–:]\s*','',s,flags=re.I)
 s=re.sub(r'^(?:שלישיית|שישיית|רביעיית|זוג|שלושה בקבוקי|שני בקבוקי|שתי בקבוקי|בקבוק של|בקבוק|שישית|שלישית)\s+','',s)
 s=re.sub(r'\s*[-–:]?\s*(?:שלישייה|שישייה|רביעייה|זוג בקבוקים|\d+\s*בקבוקים)\s*$','',s)
 return s.strip(' .-–')
def excluded(name,description=''):
 return bool(re.search(r'משלוח בלבד|דמי משלוח|תשלום (?:הפרש|בלבד|משלים)|השלמת תשלום|הפרשי תשלום|נקודת איסוף|הבחירה של|הארגז של|החבילה של|הזמנה של|עבור [\u05d0-\u05ea]+|תרומה בלבד',name))
def mixed(name):
 return bool(re.search(r'אחד מכל|מכל אחד|כל ה(?:יינות|אדומים|לבנים|כשרים)|ארגז (?:מעורב|קטן|גדול)|מארז (?:יין|יינות|איטלקי)|רביעיית יקב|שלישיית יקב|חבילת יקב|ארגז יין|חבילת בהירים|\+|ובקבוק|בקבוקים.*סוג|מבצע מקרר',name))
def image_key(url):
 s=(url or '').split('?')[0];return re.sub(r'_(?:small|medium|large|\d+x\d*)\.(\w+)$',r'.\1',s)
offers=[]; skipped=[]
for f in sorted(SITE.glob('project-*.json')):
 p=json.loads(f.read_text())['project'];slug=p.get('slug') or p['id'];url='https://www.bakbookim.co.il/projects/'+slug
 for x in p.get('products',[]):
  offer={'source':'bakbookim','sourceId':x['id'],'name':bottle_name(x['name']),'originalName':x['name'],'description':text(x.get('description')),'imageUrl':x.get('imageUrl'),'projectId':p['id'],'project':p['name'],'projectUrl':url,'date':p.get('startDate'),'sourceCreatedAt':p.get('createdAt'),'offerPrice':x.get('price')}
  if excluded(offer['name']):skipped.append({**offer,'reason':'Non-product/custom payment'});continue
  if mixed(offer['name']):skipped.append({**offer,'reason':'Mixed bundle; individual bottles must be represented separately'});continue
  offers.append(offer)
  for i,v in enumerate(x.get('variants',[])):
   offers.append({**offer,'sourceId':x['id']+':variant:'+str(i),'name':bottle_name(x['name']+' — '+v['name']),'originalName':x['name']+' — '+v['name'],'imageUrl':v.get('imageUrl') or offer['imageUrl'],'offerPrice':v.get('price')})
for f in sorted(SITE.glob('headstart-rewards-*.json')):
 if 'fetch-results' in f.name:continue
 pid=f.stem.removeprefix('headstart-rewards-');pd=json.loads((SITE/('headstart-'+pid+'.json')).read_text());p=next((x for x in pd if x.get('__typename')=='Project'),{});content=next((x for x in pd if x.get('__typename')=='ProjectContent'),{});soup=BeautifulSoup(content.get('description',''),'html.parser');imgs=[]
 for img in soup.find_all('img'):
  previous=[]
  for el in img.previous_elements:
   if getattr(el,'name',None)=='img':break
   if getattr(el,'name',None) not in ('p','h1','h2','h3','h4','strong'):continue
   t=text(str(el))
   if t and len(t)<240 and not re.search(r'מחיר|הנחה|איסוף|משלוח',t):previous.append(t)
   if len(previous)>20:break
  imgs.append({'url':'https://headstart.co.il'+img['src'] if img.get('src','').startswith('/') else img.get('src'),'names':previous})
 rows=json.loads(f.read_text())['data']['allProjectRewards']['edges']
 for e in rows:
  x=e['node'];c=(x.get('rewardContent',{}).get('nodes') or [{}])[0];name=bottle_name(c.get('title',''));desc=text(c.get('description',''))
  offer={'source':'headstart','sourceId':str(x['rewardRowId']),'name':name,'originalName':c.get('title',''),'description':desc,'imageUrl':x.get('image'),'projectId':pid,'project':p.get('name'),'projectUrl':'https://headstart.co.il/project/'+pid,'date':p.get('publishedAt'),'offerPrice':x.get('price')}
  if not name or excluded(name):skipped.append({**offer,'reason':'Non-product/custom payment'});continue
  if mixed(name):skipped.append({**offer,'reason':'Mixed bundle; individual bottles must be represented separately'});continue
  if not offer['imageUrl'] and imgs:
   scores=[(max((max(difflib.SequenceMatcher(None,norm(name),norm(t)).ratio(),difflib.SequenceMatcher(None,' '.join(sorted(norm(name).split())),' '.join(sorted(norm(t).split()))).ratio()) for t in im['names']),default=0),im) for im in imgs];score,im=max(scores,key=lambda z:z[0])
   if score>=.75:offer['imageUrl']=im['url'];offer['imageMatchScore']=round(score,3)
  offers.append(offer)
# Current Shopify entries supplement images/source IDs; public history is canonical for the new platform.
shopify=[]
for f in sorted(SITE.glob('shopify-products-page-*.json')):
 for x in json.loads(f.read_text()).get('products',[]):
  shopify.append({'id':x['id'],'name':bottle_name(x['title']),'title':x['title'],'handle':x['handle'],'description':text(x['body_html']),'images':x.get('images',[])})
(ROOT/'offers.json').write_text(json.dumps(offers,ensure_ascii=False,indent=2));(ROOT/'excluded-offers.json').write_text(json.dumps(skipped,ensure_ascii=False,indent=2));(ROOT/'shopify-current.json').write_text(json.dumps(shopify,ensure_ascii=False,indent=2))
groups=defaultdict(list)
for x in offers:groups[norm(x['name'])].append(x)
products=json.load(open(ROOT/'metadata-before.json'))['products'];aliases={}
for p in products:
 names=[p['name'],*(p.get('aliases') or [])]
 for line in p.get('importMetadata',{}).get('notes','').replace('\\n','\n').splitlines():
  if re.match(r'(?:פריט במקור|שם התשורה במקור):',line):names.append(bottle_name(line.split(':',1)[1].strip().rstrip('.')))
 aliases[str(p['_id'])]=sorted(set(names))
(ROOT/'existing-aliases.json').write_text(json.dumps(aliases,ensure_ascii=False,indent=2))
existing_index=defaultdict(set)
for id,names in aliases.items():
 for n in names:existing_index[norm(n)].add(id)
results=[]
for key,rows in groups.items():
 matched=sorted(existing_index.get(key,[]));name=rows[0]['name'];suggestions=[]
 if not matched:
  ranked=sorted(((max(difflib.SequenceMatcher(None,key,norm(n)).ratio() for n in ns),id,ns[0]) for id,ns in aliases.items()),reverse=True)
  suggestions=[{'score':round(score,3),'id':id,'name':n} for score,id,n in ranked[:2] if score>.49]
 results.append({'key':key,'name':name,'offers':len(rows),'sources':sorted(set(x['source'] for x in rows)),'matchIds':matched,'suggestions':suggestions,'imageUrls':list(dict.fromkeys(x['imageUrl'] for x in rows if x.get('imageUrl')))})
(ROOT/'candidate-groups.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps({'offers':len(offers),'groups':len(groups),'matchedGroups':sum(bool(r['matchIds']) for r in results),'excludedOffers':len(skipped),'withoutImages':sum(not r['imageUrls'] for r in results),'sources':dict(Counter(o['source'] for o in offers))},ensure_ascii=False))
