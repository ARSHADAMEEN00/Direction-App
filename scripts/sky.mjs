import { writeFileSync } from "node:fs";
// Deterministic layered landscape. Keep detailed geometry in the foreground.
let seed = 131;
const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const n = Math.round;
const grad = (id, colors, x = 0) =>
  '<linearGradient id="' +
  id +
  '" x2="' +
  x +
  '" y2="1">' +
  colors
    .map(
      (c, i) =>
        '<stop offset="' +
        i / (colors.length - 1) +
        '" stop-color="#' +
        c +
        '"/>',
    )
    .join("") +
  "</linearGradient>";
let out =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 920" preserveAspectRatio="xMidYMid slice"><defs>' +
  grad("sky", [
    "14235d",
    "374a9e",
    "7975d6",
    "e09bc5",
    "ffbf99",
    "ffe4ae",
    "fe966f",
  ]) +
  grad("lake", ["ffb58f", "c084ae", "7469b0", "27377b"]) +
  grad("sun", ["fffde0", "ffe999"]) +
  '<radialGradient id="light"><stop stop-color="#fffbd8"/><stop offset=".24" stop-color="#ffcf7b" stop-opacity=".85"/><stop offset="1" stop-color="#ff7c77" stop-opacity="0"/></radialGradient>' +
  '<g id="fir"><path d="M0 0l-4 20 2-1-6 14 3-1-6 13 4-2-10 19 7-2-11 17 6-3-10 17 21-3 2 12h4l1-11 22 4-9-17 5 2-10-19 6 4-11-21 5 3-8-17 4 3-5-14 2 2Z"/></g></defs><path fill="url(#sky)" d="M0 0h1200v720H0z"/>';
for (let i = 0; i < 158; i++) {
  const x = n(r() * 1200),
    y = n(r() * 440),
    a = r();
  out +=
    a > 0.96
      ? '<path fill="#fff" d="M' +
        x +
        " " +
        y +
        'q0 9 7 10-7 0-7 10 0-10-7-10 7-1 7-10"/>'
      : '<circle fill="#fff" opacity=".' +
        n(2 + r() * 6) +
        '" cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        (1 + r()).toFixed(1) +
        '"/>';
}
out +=
  '<circle cx="830" cy="574" r="375" fill="url(#light)"/><circle cx="830" cy="574" r="88" fill="url(#sun)"/>';
for (let i = 0; i < 32; i++) {
  const x = n(r() * 1300),
    y = n(425 + r() * 220),
    w = n(r() * 175 + 12);
  out +=
    '<path fill="#fff1d2" opacity=".26" d="M' +
    x +
    " " +
    y +
    "l" +
    w +
    " -4 -" +
    n(w * 0.64) +
    " 7h-" +
    n(w * 1.4) +
    'Z"/>';
}
const ridge = (color, ys, floor, trees = 0) => {
  let path = "M0 " + floor;
  const w = 1200 / (ys.length - 1);
  for (let x = 0; x < 1200; x += 4) {
    let k = Math.floor(x / w);
    let y = n(
      ys[k] +
        (ys[k + 1] - ys[k]) * (x / w - k) +
        Math.sin(x / 19) * 4 +
        Math.sin(x / 8) * 2 +
        r() * 5,
    );
    path += "L" + x + " " + Math.min(y, floor);
    if (trees && r() > 0.34 && y < floor - 3) {
      let size = (0.2 + r() * 0.8) * trees;
      out +=
        '<use href="#fir" transform="translate(' +
        x +
        " " +
        n(y - size * 0.77) +
        ") scale(" +
        (size / 100).toFixed(2) +
        ')" fill="#' +
        color +
        '"/>';
    }
  }
  out +=
    '<path fill="#' +
    color +
    '" d="' +
    path +
    "L1200 " +
    ys.at(-1) +
    "V" +
    floor +
    'Z"/>';
};
ridge(
  "d48598",
  [455, 507, 552, 530, 590, 553, 599, 614, 644, 610, 551, 568, 492],
  710,
);
ridge(
  "a06ba0",
  [485, 522, 577, 603, 570, 630, 598, 651, 655, 632, 610, 562, 548],
  710,
);
ridge(
  "73589a",
  [528, 570, 559, 594, 641, 639, 670, 654, 685, 647, 650, 592, 575],
  710,
);
ridge(
  "474180",
  [510, 613, 588, 656, 642, 671, 696, 702, 688, 686, 655, 635, 615],
  710,
  18,
);
out += '<path fill="url(#lake)" d="M0 704h1200v216H0z"/>';
for (let i = 0; i < 160; i++) {
  let x = n(r() * 1200),
    y = n(705 + r() * 214);
  if (i % 2) x = n(830 + (r() - 0.5) * (y - 640) * 1.1);
  out +=
    '<ellipse cx="' +
    x +
    '" cy="' +
    y +
    '" rx="' +
    n(5 + r() * 56) +
    '" ry="' +
    (r() * 2 + 0.3).toFixed(1) +
    '" fill="#fff3bf" opacity="' +
    (i % 2 ? ".55" : ".21") +
    '"/>';
}
ridge(
  "302d68",
  [572, 620, 645, 672, 693, 707, 719, 741, 754, 739, 707, 685, 662],
  726,
  34,
);
ridge(
  "1d2351",
  [623, 669, 697, 710, 764, 784, 817, 836, 811, 781, 758, 724, 690],
  768,
  65,
);
ridge(
  "111934",
  [719, 717, 773, 790, 887, 908, 968, 992, 932, 883, 867, 785, 765],
  931,
  120,
);
out +=
  '<path fill="#252456" d="M683 770h63l-11 8h-42zM717 706v60h-30ZM721 726v40h20Z"/>';
out +=
  '<path stroke="#403669" fill="none" stroke-width="3.5" stroke-linecap="round" d="M960 440q13-2 20 9 4-14 17-16m-57 40q9 0 13 7 3-10 11-12m52-56q9-2 14 5 2-9 12-12"/>';
writeFileSync("public/horizon.svg", out + "</svg>");
writeFileSync(
  "public/panorama.svg",
  out
    .replaceAll('cx="830" cy="574"', 'cx="502" cy="553"')
    .replace('d="M960', 'transform="translate(-412 -34)" d="M960')
    .replace('d="M683', 'transform="translate(-102 0)" d="M683') + "</svg>",
);
