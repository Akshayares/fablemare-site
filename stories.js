/* The Fablemare story database. To add an episode, copy one story block and change its details:
   the Atlas then makes the marker, the filter match, the panel and the tour stop by itself.

   status: 'published' (gold marker) or 'upcoming' (dim marker with a lock)
   at:     [longitude, latitude] of the marker
   view:   where the camera goes; r is the distance to the ground (smaller = closer), head turns the camera */
window.FablemareStories = {
  region: {
    kicker: 'Chapter one · 3 stories', title: 'The Arabian Gulf',
    text: 'Where Fablemare begins: warnings told on the corniche after dark, by pearl divers on the night watch, and around the coffee pot in a desert majlis.',
    view: { lon: 52.6, lat: 25.3, r: .4 }, link: ['See the Gulf legends', '/#archive']
  },
  categories: { shore: 'Shore legends', sea: 'Sea legends', desert: 'Desert legends' },
  stories: [
    {
      id: 'umm', title: 'Umm Al Duwais', episode: 'Episode 01', status: 'published', category: 'shore',
      at: [55.14, 25.1], view: { lon: 55.19, lat: 25.13, r: .034, head: 38 }, image: '/umm.jpg',
      text: 'The woman who smells of oud and gold, walking the shore road at night. Emirati parents warned that whoever follows her does not come home.',
      facts: [['Where', 'UAE coast'], ['Film', '8:24'], ['Game', "Don't Look Back"]],
      youtube: 'MiiYlpz9rpM', page: '/legends/umm-al-duwais.html', game: '/follow/', line: 'She smells of oud and gold.'
    },
    {
      id: 'bud', title: 'Bu Darya', episode: 'Episode 02', status: 'published', category: 'sea',
      at: [52.25, 26.2], view: { lon: 52.1, lat: 26.0, r: .12, head: -25 }, image: '/budarya.jpg',
      text: 'The Father of the Sea. Pearl divers said he climbs aboard while the crew sleeps, or calls from the black water like a drowning man.',
      facts: [['Where', 'Gulf pearl banks'], ['Film', '9:23'], ['Game', 'Black Water'], ['Told by', 'Pearling crews']],
      youtube: 'h_vC0NIn3V0', page: '/legends/bu-darya.html', game: '/games/bu-darya/', line: 'Count the sleepers first.'
    },
    {
      id: 'guest', title: 'The Guest', episode: 'Episode 03', status: 'upcoming', category: 'desert',
      at: [54.2, 22.93], view: { lon: 54.2, lat: 22.96, r: .03, head: 200 }, image: '/guest-wide.jpg',
      text: 'A farm at the end of a dead caravan road. Three knocks. A guest whose coffee cup must never be left empty.',
      facts: [['Where', 'Desert interior'], ['Film', '8:45'], ['Game', 'The Last Pour'], ['Status', 'Finished · not yet released']],
      page: '/legends/the-guest.html', game: '/games/the-guest/', line: 'Keep his cup full. Never ask his name.'
    }
  ],
  /* faint lights that only appear once the visitor is close */
  undiscovered: [
    { id: 'u-kuwait', at: [47.6, 29.15] }, { id: 'u-saudi', at: [48.9, 24.4] }, { id: 'u-oman', at: [57.3, 22.4] }
  ],
  /* n is the country's number in atlas/countries.png divided by 20 */
  countries: [
    { id: 'uae', n: 1, name: 'United Arab Emirates', label: [54.6, 23.75], view: { lon: 54.4, lat: 24.3, r: .14 }, stories: ['umm', 'guest'] },
    { id: 'qatar', n: 2, name: 'Qatar', label: [51.2, 25.45], view: { lon: 51.4, lat: 25.4, r: .085 }, stories: ['bud'], note: 'The old pearl banks lie offshore, in the open Gulf.' },
    { id: 'bahrain', n: 3, name: 'Bahrain', label: [50.55, 26.02], view: { lon: 50.8, lat: 26.05, r: .06 }, stories: ['bud'], note: 'The old pearl banks lie offshore, in the open Gulf.' },
    { id: 'kuwait', n: 4, name: 'Kuwait', label: [47.6, 29.45], view: { lon: 47.7, lat: 29.25, r: .085 }, stories: [] },
    { id: 'oman', n: 5, name: 'Oman', label: [56.9, 21.6], view: { lon: 57.2, lat: 22.4, r: .2 }, stories: [] },
    { id: 'saudi', n: 6, name: 'Saudi Arabia', label: [46.6, 23.1], view: { lon: 47.4, lat: 24.4, r: .3 }, stories: [] }
  ]
};
