"""Independent arithmetic, with no imports from the TypeScript implementation."""
import json, math, statistics
from pathlib import Path
import pytest
ROOT = Path(__file__).resolve().parents[1]
JS = json.loads((ROOT / 'tests/js-benchmarks.json').read_text())
P = json.loads((ROOT / 'public/data/synthetic-project.json').read_text())

def test_moisture():
    water, dry = 162-150, 150-30
    assert water == JS['moisture']['water'] == 12
    assert dry == JS['moisture']['dry'] == 120
    assert 100*water/dry == JS['moisture']['value'] == 10

def test_density():
    bulk = 2.09/.001
    dry = bulk/1.1
    assert bulk == pytest.approx(JS['density']['bulk'])
    assert dry == pytest.approx(1900)
    assert 100*dry/2000 == pytest.approx(JS['density']['value'])

def test_sand():
    hole = (2-.5)/1500
    assert hole == JS['sand']['volume'] == .001
    assert 100*((2.09/hole)/1.1)/2000 == pytest.approx(95)

def test_proctor():
    observations = [(6,1800),(8,1950),(10,2000),(12,1950),(14,1800)]
    peak = max(observations,key=lambda x:x[1])
    assert JS['proctor']['observed'] == dict(x=peak[0],y=pytest.approx(peak[1]))
    assert JS['proctor']['fitted']['x'] == pytest.approx(10)
    assert JS['proctor']['fitted']['y'] == pytest.approx(2000)

def test_cbr():
    assert 100*1.344/13.44 == pytest.approx(JS['cbr']['c25'])
    assert 100*1.6128/20.16 == pytest.approx(JS['cbr']['c5'])
    assert JS['cbr']['value'] == pytest.approx(10)

def test_sieve():
    cumulative=0
    passing=[]
    for retained in [0,200,300,250,200]:
        cumulative+=retained
        passing.append(100*(1000-cumulative)/1000)
    assert passing == [100,80,50,25,5]
    assert sum([0,200,300,250,200,50])/1000*100 == 100

def test_shape():
    assert 100*180/1000 == JS['shape']['fi'] == 18
    assert 100*(180+90)/1000 == JS['shape']['combined'] == 27

@pytest.mark.parametrize('name,expected', [('absorption',100*(2050-2000)/2000),('impact',100*60/300),('crushing',100*700/3000),('abrasion',100*(3000-2400)/3000)])
def test_aggregate(name,expected):
    assert JS[name] == pytest.approx(expected)

def test_cube_and_group():
    values=[load*1000/(150*150) for load in [630,675,720]]
    assert values == [28,30,32]
    assert JS['cube']['value'] == 30
    assert JS['stats']['mean'] == statistics.mean(values)
    assert JS['stats']['sd'] == statistics.stdev(values) == 2

def test_sampling():
    required=math.ceil(1800/500)
    locations={'A','B','C'} # linked retest is not a fourth independent location
    assert required == 4
    assert len(locations)/required*100 == 75
    assert required-len(locations) == 1

def test_synthetic_raw_observations():
    count=0
    for t in P['tests']:
        if t['value'] is None: continue
        raw=t['raw']; metric=t['metric']; expected=None
        if metric=='Relative compaction': expected=100*(raw['wetKg']/raw['volumeM3'])/(1+raw['moisture']/100)/raw['mdd']
        elif metric=='CBR': expected=100*raw['points'][1]['y']/raw['referenceLoads'][0]
        elif metric=='Water absorption': expected=100*(raw['ssd']-raw['dry'])/raw['dry']
        elif metric=='Combined shape index': expected=100*(raw['flaky']+raw['elongatedNonflaky'])/raw['eligible']
        elif metric=='Compressive strength': expected=raw['loadKN']*1000/(raw['xMM']*raw['yMM'])
        if expected is not None:
            assert t['value'] == pytest.approx(expected), t['id']
            count+=1
    assert count>150
