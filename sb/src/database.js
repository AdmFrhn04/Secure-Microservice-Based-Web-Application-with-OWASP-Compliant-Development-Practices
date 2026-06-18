const Datastore = require('@seald-io/nedb');
const path = require('path');
const dbPath = path.join(__dirname, '../data');

const raw = {
  users:    new Datastore({ filename: path.join(dbPath, 'users.db'),    autoload: true }),
  bookings: new Datastore({ filename: path.join(dbPath, 'bookings.db'), autoload: true }),
  services: new Datastore({ filename: path.join(dbPath, 'services.db'), autoload: true }),
  auditlog: new Datastore({ filename: path.join(dbPath, 'auditlog.db'), autoload: true }),
};

raw.users.ensureIndex({ fieldName: 'username', unique: true });
raw.users.ensureIndex({ fieldName: 'email',    unique: true });

function wrap(ds) {
  return {
    find:    (q, s)  => ds.findAsync(q).then(d => s ? d.sort((a,b) => Object.keys(s).reduce((r,k)=>r||((a[k]>b[k]?1:-1)*s[k]),0)) : d),
    findOne: (q)     => ds.findOneAsync(q),
    insert:  (d)     => ds.insertAsync(d),
    update:  (q,u,o) => ds.updateAsync(q, u, o||{}),
    remove:  (q,o)   => ds.removeAsync(q, o||{}),
    count:   (q)     => ds.countAsync(q),
  };
}

module.exports = { users: wrap(raw.users), bookings: wrap(raw.bookings), services: wrap(raw.services), auditlog: wrap(raw.auditlog) };
