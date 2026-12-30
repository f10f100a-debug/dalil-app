import sys,re
p='tools/fayd/springlayer.py';s=open(p).read()
def r(a,b,c=1):
    global s;assert s.count(a)==c,(a,s.count(a));s=s.replace(a,b)
for b in('B04','B08','SCL'):r(f'h["{b}"] + "?" + s2.token(h["{b}"])',f'(h["{b}"] if h["{b}"].startswith("n29/") else h["{b}"] + "?" + s2.token(h["{b}"]))')
r('    by = lambda its:','    nowi += json.load(open("n29/items.json"))\n    by = lambda its:')
if sys.argv[1]=='zone':
    r('    return K_OUT + (1 - K_OUT) * m','''    z = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
    T = z(lon, 37.8, 38.05) * z(lon, 38.95, 38.7) * z(lat, 23.3, 23.55) * z(lat, 24.45, 24.2)
    return (K_OUT + (1 - K_OUT) * m) * (1 - T)''')
open(p,'w').write(s)
