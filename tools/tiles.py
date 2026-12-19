"""Download just the 20 vector tiles used to build the offline map."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

folder = Path(__file__).parent / "tiles"
folder.mkdir(exist_ok=True)
session = requests.Session()
session.headers.update({'User-Agent': 'NeonRider-Shanghai/1.0 offline map builder'})
session.mount("https://", HTTPAdapter(max_retries=Retry(total=3,backoff_factor=1,status_forcelist=[502,503,504])))
url = session.get("https://tiles.openfreemap.org/planet",timeout=30).json()['tiles'][0]

def save(tile):
    x,y = tile
    path = folder / f'{x}-{y}.pbf'
    if path.exists(): return
    r = session.get(url.format(z=14,x=x,y=y),timeout=30)
    r.raise_for_status()
    print(path.name,len(r.content))
    path.write_bytes(r.content)

with ThreadPoolExecutor(4) as pool:
    list(pool.map(save, [(x,y) for x in range(13718,13723) for y in range(6692,6696)]))
