"""Every open position of the day, from the one file that carries them all."""

import gzip, json, urllib.request

URL = "https://www.quivad.com/api/positions.jsonl.gz"

with urllib.request.urlopen(URL) as answer:
    lines = gzip.decompress(answer.read()).decode("utf-8").splitlines()

positions = [json.loads(line) for line in lines if line]
print(len(positions), "open positions")

# A market that does not publish the same MEASURE is not compared to one that
# does: FINRA counts shares where every European register counts capital, and
# the unit travels with every figure for that reason.
percent = [p for p in positions if p["unit"] == "percent"]
heaviest = max(percent, key=lambda p: p["size"])
print(heaviest["company"], heaviest["size"], "% held by", heaviest["holder"] or "the market")
