"""The files a new project starts with."""

STARTER_FILES: dict[str, str] = {
    "index.html": """<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>My project</title>
    <link rel="stylesheet" href="style.css" />
  </head>
  <body>
    <h1>My project</h1>
    <button id="counter">Clicked 0 times</button>
    <script src="script.js"></script>
  </body>
</html>
""",
    "style.css": """body {
  font-family: system-ui, sans-serif;
  margin: 2rem;
}

button {
  font-size: 1rem;
  padding: 0.5rem 1rem;
}
""",
    "script.js": """const button = document.getElementById("counter");
let count = 0;

button.addEventListener("click", () => {
  count += 1;
  button.textContent = `Clicked ${count} times`;
  console.log(`Clicked ${count} times`);
});
""",
}
