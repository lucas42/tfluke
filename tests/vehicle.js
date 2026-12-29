import test from 'ava';
import TFLFetcher from '../src/fetchers/tfl.js';
import Route from '../src/classes/route.js';
import Stop from '../src/classes/stop.js';
import Vehicle from '../src/classes/vehicle.js';
import Network from '../src/classes/network.js';

const network = new Network('tfl');
const route = new Route(network, 'victoria');
route.setField('mode', 'tube');

let arrivals = [];
let requested;
global.fetch = async url => {
	requested = url;
	return { status: 200, headers: { get: () => null }, json: async () => arrivals };
};

test.serial('A request cannot create a route', async t => {
	for (const name of ['made-up', 'unknown', undefined, ['victoria', 'victoria']]) {
		await t.throwsAsync(() => Promise.resolve(TFLFetcher.fetchData('vehicle', '123', {route: name, mode: 'tube'})).catch(e => { throw new Error(e) }), {message: 'notfound'});
	}
	t.is(Route.getAll().length, 1);
	t.is(Vehicle.getAll().length, 0);
});

test.serial('A request cannot create a vehicle which TfL does not know about', async t => {
	arrivals = [];
	await TFLFetcher.fetchData('vehicle', '123', {route: 'victoria'}).then(() => t.fail(), e => t.is(e, 'notfound'));
	t.is(Vehicle.getAll().length, 0);
});

test.serial('A request cannot change the mode of a route', async t => {
	arrivals = [{lineId: 'victoria', vehicleId: '123', naptanId: 'A', stationName: 'Stop A', platformName: 'null', expectedArrival: '2026-01-01T00:00:00Z'}];
	const data = await TFLFetcher.fetchData('vehicle', 'victoria_123', {route: 'victoria', mode: 'bus'});
	t.is(route.getField('mode'), 'tube');
	t.is(data.setNo, '123');
});

test.serial('The vehicle id is encoded in the upstream request', async t => {
	await TFLFetcher.fetchData('vehicle', 'a%3Fb%3Dc', {route: 'victoria'}).catch(() => {});
	t.true(requested.startsWith('https://api.tfl.gov.uk/Vehicle/a%3Fb%3Dc/Arrivals?'));
});

test.serial('A list of lines or a variation of a stop does not create anything', async t => {
	const stops = Stop.getAll().length;
	arrivals = [{id: 'victoria', name: 'Victoria'}, {id: 'central', name: 'Central'}];
	await TFLFetcher.fetchData('route', 'victoria,central', {}).then(() => t.fail(), e => t.is(e, 'notfound'));
	arrivals = {naptanId: '940GZZLUOXC', id: '940GZZLUOXC', commonName: 'Oxford Circus'};
	for (const id of ['940gzzluoxc', '9400ZZLUOXC1', 'A,B', 'A?x=1', 'A/Arrivals', 'A%3Fx']) {
		await TFLFetcher.fetchData('stop', id, {}).then(() => t.fail(), e => t.is(e, 'notfound'));
	}
	t.is(Route.getAll().length, 1);
	t.is(Stop.getAll().length, stops);
});

test.serial('A known station in a hub is still served', async t => {
	new Stop(network, '940GZZLUKSX');
	arrivals = {naptanId: 'HUBKGX', id: 'HUBKGX', commonName: "King's Cross", lineModeGroups: [], lineGroup: []};
	const data = await TFLFetcher.fetchData('stop', '940GZZLUKSX', {});
	t.is(data.title, "King's Cross");
});

test.serial('A vehicle id cannot be padded or paired with another route', async t => {
	const other = new Route(network, '25');
	const vehicles = Vehicle.getAll().length;
	arrivals = [{lineId: 'victoria', vehicleId: '123', naptanId: 'B', stationName: 'Stop B', expectedArrival: '2026-01-01T00:00:00Z'}];
	for (const [id, name] of [['victoria_123_x', 'victoria'], ['_123', 'victoria'], ['123,999', 'victoria'], ['victoria_123', '25'], ['123', '25']]) {
		await TFLFetcher.fetchData('vehicle', id, {route: name}).then(() => t.fail(), e => t.is(e, 'notfound'));
	}
	t.is(Vehicle.getAll().length, vehicles);
	t.is(Stop.getById([network.getIndex(), 'B']), null);
	t.falsy(other.getField('mode'));
});

test.serial('A bus stop inside a hub is served when first requested', async t => {
	arrivals = {naptanId: 'HUBBAN', id: 'HUBBAN', commonName: 'Bank', lineModeGroups: [], lineGroup: [],
		children: [{naptanId: '490G000013', children: [{naptanId: '490000013D'}]}]};
	const data = await TFLFetcher.fetchData('stop', '490000013D', {});
	t.is(data.title, 'Bank');
});
