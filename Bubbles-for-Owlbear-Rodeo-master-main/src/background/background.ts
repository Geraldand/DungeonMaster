import OBR from "@owlbear-rodeo/sdk";
import startBackground from "./statAttachments";

OBR.onReady(async () => {
  printVersionToConsole();
  startBackground();
});

function printVersionToConsole() {
  fetch("/manifest.json")
    .then((response) => response.json())
    .then((json) =>
      console.log(json["name"] + " - version: " + json["version"]),
    );
}