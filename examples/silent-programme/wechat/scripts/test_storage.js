const assert = require('node:assert/strict');
const store = new Map();
let navigation;
let blocked = false;
global.wx = {
  getStorageSync: key => store.get(key),
  setStorageSync(key, value) {
    if (blocked) throw new Error('full');
    store.set(key, value);
  },
  navigateTo({ url }) { navigation = url; },
  reLaunch({ url }) { navigation = url; },
  setNavigationBarTitle() {}
};

function openPage(modulePath) {
  let page;
  global.Page = spec => { page = { ...spec, data: { ...spec.data }, setData(changes) { Object.assign(this.data, changes); } }; };
  delete require.cache[require.resolve(modulePath)];
  require(modulePath);
  return page;
}

const home = openPage('../pages/home/home');
home.onShow();
const id = home.data.films[1].id;
home.openFilm({ currentTarget: { dataset: { id } } });
assert.equal(navigation, '/pages/film/film?id=' + id);
const details = openPage('../pages/film/film');
details.onLoad({ id });
details.toggleFavorite();
assert.equal(details.data.favorite, true);
home.onShow();
assert.ok(home.data.films.find(film => film.id === id).favorite);
const restored = openPage('../pages/film/film');
restored.onLoad({ id });
assert.ok(restored.data.favorite);
assert.equal(restored.onShareAppMessage().path, navigation);
assert.equal(restored.onShareAppMessage().imageUrl, '/' + restored.data.film.image);
blocked = true;
restored.toggleFavorite();
assert.ok(restored.data.favorite && restored.data.status);
blocked = false;
restored.toggleFavorite();
home.onShow();
assert.equal(home.data.films.find(film => film.id === id).favorite, false);
const key = 'silent-programme:favorites:v1';
store.set(key, 'damaged');
restored.toggleFavorite();
assert.equal(store.get(key), 'damaged');
assert.ok(restored.data.status);
const missing = openPage('../pages/film/film');
missing.onLoad({ id: 'missing' });
missing.openProgramme();
assert.equal(navigation, '/pages/home/home');
const data = require('../data/programme');
assert.equal(details.data.film.venue, data.films[1].venue || data.venue);
const revised = { ...data.films[1], time: '14:32', end: '15:07', venue: '东厅' };
data.films[1] = revised;
const revisedHome = openPage('../pages/home/home');
revisedHome.onShow();
assert.equal(revisedHome.data.eventVenue, '影厅见各场次');
const revisedDetails = openPage('../pages/film/film');
revisedDetails.onLoad({ id });
for (const key of ['time', 'end', 'venue']) {
  assert.equal(revisedHome.data.films[1][key], revised[key]);
  assert.equal(revisedDetails.data.film[key], revised[key]);
}
console.log('PASS mocked WeChat navigation, schedule, resume, local storage, failures and share data');
