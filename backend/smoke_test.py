import json
import urllib.request

BASE = "http://127.0.0.1:8001"


def call(method, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(
        BASE + path,
        data=data,
        method=method,
        headers={"Content-Type": "application/json"} if body is not None else {},
    )
    with urllib.request.urlopen(req) as res:
        return json.load(res)


print("health", call("GET", "/api/health"))
created = call("POST", "/api/rooms", {"names": ["Ada", "Bea", "Cal"]})
code = created["code"]
print("created", code)
tokens = {}
for name in ["Ada", "Bea", "Cal"]:
    joined = call("POST", f"/api/rooms/{code}/join", {"name": name})
    tokens[name] = joined["memberToken"]
    print("joined", name, joined["room"]["joinedCount"])
drawn = call("POST", f"/api/rooms/{code}/draw", {"hostToken": created["hostToken"]})
print("drawn", drawn["room"]["status"])
for name, token in tokens.items():
    reveal = call("POST", f"/api/rooms/{code}/reveal", {"memberToken": token})
    print(name, "->", reveal["santaFor"])
local = call("POST", "/api/local-draw", {"names": ["Ada", "Bea", "Cal"]})
print("local", local["assignments"])
print("OK")
