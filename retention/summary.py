import json, statistics, sys
for f in sys.argv[1:]:
    data=[json.loads(line) for line in open(f)]
    assert len(data)==24
    print(data[0]['node'], 'events, text padding, median additional live heap in MiB before and after, reduction')
    for n,b in sorted({(r['n'],r['size']) for r in data}):
        vals=[]
        for side in ('before','after'):
            rows=[r for r in data if (r['side'],r['n'],r['size'])==(side,n,b)]
            assert sorted(r['pass'] for r in rows)==[1,2,3] and all(r['posts']==1 for r in rows)
            vals.append(statistics.median(r['held'] for r in rows)/2**20)
        print(n,b,'%.3f %.3f %.2f%%'%(*vals,100*(1-vals[1]/vals[0])))
