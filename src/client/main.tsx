import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { BillPage } from "./BillPage";
import { Home } from "./Home";
import { initPreferences, Preferences } from "./prefs";
import "./style.css";

function App() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener("popstate", update);
    return () => removeEventListener("popstate", update);
  }, []);
  useEffect(() => {
    if (path === "/") document.title = "Northstar Bills";
  }, [path]);
  const id = /^\/r\/([^/]+)\/?$/.exec(path)?.[1];
  return (
    <>
      {id ? <BillPage key={id} id={id} /> : <Home />}
      <Preferences />
    </>
  );
}

const draw = () => render(<App />, document.getElementById("app")!);
initPreferences(draw);
draw();
