const demo = new URLSearchParams(location.search).get("demo");
if (demo === "wall") void import("../wall/page");
else if (demo === "shower") void import("../shower/page");
else if (demo === "bim") void import("./bim-page");
else if (demo === "bench") void import("./bench-page");
else if (demo === "loose") void import("./lab-bend-page");
else if (demo === "options") void import("./options-page");
else if (demo === "finish") void import("./finish-page");
else if (demo === "pair") void import("./lab-pair-page");
else if (demo === "shared") void import("./shared-page");
else if (demo === "pin") void import("./pin-page");
else if (demo === "cone" || demo === "sweep") {
  const showJobError = (error: Error) => {
    if (new URLSearchParams(location.search).get("case") !== "job") throw error;
    document.title = "Reach · Saved job";
    const root = document.getElementById("app")!;
    root.innerHTML =
      '<section class="jobError"><h1>Cannot open this saved job</h1><p></p><a href="./">Return to lab</a> · <a href="?demo=' +
      demo +
      '&case=job" target="_blank" rel="noopener">Try a fresh tab</a></section>';
    root.querySelector("p")!.textContent = error.message;
  };
  if (demo === "cone") void import("./cone-page").catch(showJobError);
  else void import("./sweep").catch(showJobError);
} else if (new URLSearchParams(location.search).get("demo") === "grid") {
  void import("./grid-demo");
} else if (
  ["volume", "axis", "swap", "tape"].includes(
    new URLSearchParams(location.search).get("demo") ?? "",
  )
) {
  void import("./volume");
} else {
  void import("./main");
}
