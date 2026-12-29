if (new URLSearchParams(location.search).get("demo") === "sweep") {
  void import("./sweep");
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
