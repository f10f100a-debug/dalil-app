# توقع ساعة بساعة لنقطة واحدة (أداة داخلية لـClaude): 3 نماذج، أقرب 9 نقاط (شبكة 0.25°) حول النقطة — يومين
import json, os, sys, time, urllib.request, urllib.parse
lat, lng, days = float(os.environ['LAT']), float(os.environ['LNG']), int(os.environ.get('DAYS', '3'))
pts = [(lat + a * .25, lng + b * .25) for a in (-1, 0, 1) for b in (-1, 0, 1)]
out = {'lat': lat, 'lng': lng, 'pts': pts, 'models': {}}
for m in ['ecmwf_ifs025', 'gfs_seamless', 'icon_seamless']:
    q = {'latitude': ','.join(f'{p[0]:.2f}' for p in pts), 'longitude': ','.join(f'{p[1]:.2f}' for p in pts),
         'hourly': 'precipitation,weather_code,cape', 'models': m, 'timezone': 'Asia/Riyadh', 'forecast_days': days}
    for t in range(5):
        try: d = json.loads(urllib.request.urlopen('https://api.open-meteo.com/v1/forecast?' + urllib.parse.urlencode(q), timeout=90).read()); break
        except Exception as e: print('retry', m, e); time.sleep(20)
    d = d if isinstance(d, list) else [d]
    out['time'] = d[0]['hourly']['time']
    out['models'][m] = [{'p': x['hourly']['precipitation'], 'w': x['hourly']['weather_code'], 'c': x['hourly'].get('cape')} for x in d]
json.dump(out, open('point.json', 'w'))
print('ok')
