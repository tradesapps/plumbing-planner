if (new URLSearchParams(location.search).get("demo") === "grid") {
  void import("./grid-demo");
} else if (new URLSearchParams(location.search).get("demo") === "volume") {
  void import("./volume");
} else {
  void import("./main");
}
