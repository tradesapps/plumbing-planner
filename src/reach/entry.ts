if (new URLSearchParams(location.search).get("demo") === "grid") {
  void import("./grid-demo");
} else {
  void import("./main");
}
