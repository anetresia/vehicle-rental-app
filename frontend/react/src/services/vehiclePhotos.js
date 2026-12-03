import honda from "../assets/brand/honda-vezel-2021.jpg";
import toyota from "../assets/brand/toyota-prius-2020.jpg";

const bundledPhotos = new Map([
  ["2018-2023 Toyota Prius.jpg", {
    src: toyota,
    author: "TTTNIS",
    source: "https://commons.wikimedia.org/wiki/File:2018-2023_Toyota_Prius.jpg",
    license: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  }],
  ["Honda VEZEL e-HEV Z 2WD (6AA-RV5) front.jpg", {
    src: honda,
    author: "Tokumeigakarinoaoshima",
    source: "https://commons.wikimedia.org/wiki/File:Honda_VEZEL_e-HEV_Z_2WD_(6AA-RV5)_front.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  }],
]);

export function bundledVehiclePhoto(image) {
  if (!image) return undefined;
  try {
    const url = new URL(image);
    const prefix = "/wiki/Special:FilePath/";
    if (url.origin !== "https://commons.wikimedia.org" || !url.pathname.startsWith(prefix)) return undefined;
    const filename = decodeURIComponent(url.pathname.slice(prefix.length)).replaceAll("_", " ");
    return bundledPhotos.get(filename);
  } catch {
    return undefined;
  }
}
