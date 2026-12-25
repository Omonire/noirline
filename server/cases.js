// The case deck. This is the single source of truth for the three cases:
// db/setup.js seeds it into Neon, and relay.js falls back to it if the
// database is not reachable, so the detective can still answer the phone.

export const CASES = [
  {
    id: 'vogue',
    sortOrder: 1,
    title: 'The Vanishing at the Vogue',
    year: 1947,
    location: 'The Vogue Ballroom, Chicago',
    client: 'Vivienne LaRue, torch singer',
    mission: 'Find who lifted the Blue Hour sapphire necklace during the midnight waltz.',
    stolen: 'The Blue Hour, a sapphire necklace worth a small fortune',
    summary:
      'At the stroke of midnight on New Year\'s Eve, Vivienne LaRue stepped off the dance floor and found her sapphire necklace gone. The clasp was snapped clean and the whole ballroom swears it saw nothing.',
    suspects: [
      {
        id: 'teddy',
        name: 'Teddy Malone',
        role: 'Bandleader',
        alibi: 'Says he never left the bandstand during the midnight waltz, eyes on his horn.',
        tell: 'His trumpet case has a fresh dent and the latch is jammed shut.',
      },
      {
        id: 'dotty',
        name: 'Dotty Crane',
        role: 'Hat-check girl',
        alibi: 'Swears she stood at the hat-check window all night without moving.',
        tell: 'The hat-check window was empty during the midnight waltz, and a bottle of violet cologne sits open on her stool.',
      },
      {
        id: 'lionel',
        name: 'Lionel Ashby',
        role: 'Society photographer',
        alibi: 'Claims he photographed Vivienne at midnight, the flash lighting up the whole ballroom.',
        tell: 'His flash bulb is ice cold and his film counter has not moved.',
      },
      {
        id: 'babs',
        name: 'Babs Whitlock',
        role: 'Rival torch singer',
        alibi: 'Was in the powder room fixing her lipstick when the necklace went missing.',
        tell: 'She wears gardenias, heavy and sweet, and the coat room smells of nothing but rain and tobacco.',
      },
    ],
    clues: [
      'The clasp on the necklace was snapped clean, not cut. Somebody opened it from behind while Vivienne danced.',
      'Vivienne hung her mink at the hat-check window at quarter to midnight. Dotty Crane took it with a smile.',
      'The hat-check window sat empty during the midnight waltz, though Dotty swears she never left it.',
      'A trace of cheap violet cologne hangs around the hat boxes behind the counter.',
      'Lionel Ashby\'s camera flash bulb is stone cold. He never took the picture he says he took.',
    ],
    culpritId: 'dotty',
    verdict:
      'Dotty Crane lifted the necklace when Vivienne checked her mink, snapped the clasp, and hid the sapphires in a hat box she mailed out before the band played the last chorus. The violet cologne gave her away.',
  },
  {
    id: 'pier-nine',
    sortOrder: 2,
    title: 'The Ghost of Pier Nine',
    year: 1949,
    location: 'Pier Nine, the East Docks',
    client: 'Mr. Aldous Pike, shipping magnate',
    mission: 'Find who walked off with a sealed crate of Chinese silk from a locked warehouse.',
    stolen: 'Forty bolts of imported silk, worth more than the warehouse it sat in',
    summary:
      'A crate of silk vanished from a locked warehouse at Pier Nine. The chain never left the doors, the night watchman swears nothing moved, and yet the silk is gone.',
    suspects: [
      {
        id: 'hale',
        name: 'Captain Roy Hale',
        role: 'Ship captain',
        alibi: 'Was aboard the Orion signing off on the cargo until dawn.',
        tell: 'His manifest says forty bolts landed, but the crate\'s shipping weight is recorded as twelve pounds.',
      },
      {
        id: 'edie',
        name: 'Edie Voss',
        role: 'Customs clerk',
        alibi: 'Says she stamped the papers at her desk and went home at eight.',
        tell: 'The customs ink on the release form is still tacky at nine the next morning.',
      },
      {
        id: 'sal',
        name: 'Sal Bruno',
        role: 'Dock foreman',
        alibi: 'Claims he was across the pier fixing a jammed crane with three men who can vouch for him.',
        tell: 'His three men vouch for him, but his dog spent the night barking at the front gate, not the water.',
      },
    ],
    clues: [
      'The warehouse doors were chained from the outside. Nobody forced them, and the chain never left the rings.',
      'A customs release form let a "damaged crate" leave through the front gate at half past midnight.',
      'The release form was signed by Edie Voss, who swears she went home at eight.',
      'The ink on that release form was still wet when the morning shift found it. Edie\'s desk pen has a cracked nib that pools ink.',
      'The silk weighed next to nothing on the manifest because someone entered twelve pounds where it should read five hundred.',
    ],
    culpritId: 'edie',
    verdict:
      'Edie Voss never went home at eight. She wrote a customs release for a damaged crate, walked the silk out the front gate in a handcart, and let the night watchman believe the doors never opened. The wet ink on the form sealed it.',
  },
  {
    id: 'countess',
    sortOrder: 3,
    title: 'The Countess Cries Wolf',
    year: 1951,
    location: 'The Meridian Hotel, suite twelve oh four',
    client: 'Countess Ilse Morvay',
    mission: 'Find who replaced the Azure Star ruby with a cheap paste copy.',
    stolen: 'The Azure Star, a ruby the size of a robin\'s egg',
    summary:
      'The countess opened her hotel safe this morning and found the Azure Star replaced by a paste copy. The safe was locked, the hotel door was bolted, and nobody saw a thing.',
    suspects: [
      {
        id: 'green',
        name: 'Mr. Percival Green',
        role: 'Family jeweler',
        alibi: 'Says he has not touched the stone since he cleaned and re-set it a month ago.',
        tell: 'His loupe is scratched fresh at the rim, and a paste wafer of the same size sits in his repair tray.',
      },
      {
        id: 'coach',
        name: 'Bruno Kessler',
        role: 'Chauffeur',
        alibi: 'Was parked outside the hotel all night, asleep at the wheel.',
        tell: 'The hotel garage log shows the car left at two in the morning and came back at three.',
      },
      {
        id: 'nephew',
        name: 'Viktor Morvay',
        role: 'The countess\'s nephew',
        alibi: 'Was at the card tables in the lobby until the manager asked him to leave.',
        tell: 'The card room staff remember him asking loudly where his aunt kept her safe key.',
      },
    ],
    clues: [
      'The safe was not forced. Whoever opened it knew the combination.',
      'The ruby in the safe is paste. It is a neat copy, cut to the same size, but it feels warm and light in the hand.',
      'Mr. Green cleaned the necklace a month ago. A paste wafer of the same size is missing from his repair tray.',
      'The countess called Mr. Green last week to ask him to open the safe and check the setting, then cancelled at the last minute.',
      'Bruno\'s garage log says the car left at two in the morning. He never mentions it.',
    ],
    culpritId: 'green',
    verdict:
      'Percival Green swapped the stone when he cleaned it a month ago and left the paste copy in its place. When the countess called him to check the setting, he panicked and cancelled. The missing paste wafer and the fresh scratch on his loupe tell the rest.',
  },
];
