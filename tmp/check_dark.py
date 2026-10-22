import os, re

dark_files = {}
for root, dirs, files in os.walk("./src"):
    for file in files:
        if file.endswith((".tsx", ".ts")):
            p = os.path.join(root, file)
            with open(p, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
            matches = re.findall(r"\bdark:[^\s\"'`]+", content)
            if matches:
                dark_files[p] = len(matches)

print("Files with dark: classes:", len(dark_files))
for p, c in sorted(dark_files.items(), key=lambda x: -x[1])[:30]:
    print(f"{p}: {c}")
