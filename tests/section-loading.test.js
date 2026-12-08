const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const source = readFileSync(join(__dirname, '../app.js'), 'utf8');
const loader = source.slice(source.indexOf('async function loadSections()'), source.indexOf('function escapeHtml('));
async function load({ denySections = false, denyBranches = false } = {}) {
    const status = [], renders = [];
    const filter = { value: 'all', innerHTML: '' };
    Object.defineProperty(filter, 'options', { get: () => [...filter.innerHTML.matchAll(/value="([^"]*)"/g)].map(match => ({ value: match[1] })) });
    const env = {
        currentUser: { uid: 'teacher', email: 'teacher@example.com' }, sections: [], schoolBranches: [], sectionsLoadError: '', activeSectionId: null,
        els: { sectionBranch: {}, sectionBranchFilter: filter }, db: {}, COLLECTIONS: { classSections: 'classSections' }, MEMBER_ROLES: ['viewer', 'admin'],
        collection: (db, path) => path, query: path => path, where: () => ({}), compareSections: () => 0, esc: String,
        getDocs: async path => {
            if ((path === 'classSections' && denySections) || (path === 'schoolBranches' && denyBranches)) throw Object.assign(new Error('Access denied'), { code: 'permission-denied' });
            return { docs: path === 'classSections' ? [{ id: 'legacy', data: () => ({ sectionName: 'Legacy' }) },
                { id: 'assigned', data: () => ({ sectionName: 'Assigned', branchId: 'SGD', orgId: 'DSS' }) }]
                : [{ id: 'SGD', data: () => ({ name: 'Sangareddy', orgId: 'DSS' }) }] };
        },
        setStatus: text => status.push(text), toast: () => {}, closeStudentPanel: () => {},
        renderSections: () => renders.push(true)
    };
    const execute = new Function(...Object.keys(env), `${loader}; return loadSections().then(()=>({sections,schoolBranches,sectionsLoadError}));`);
    return { ...(await execute(...Object.values(env))), status: status.at(-1), renders };
}
test('denied optional branch metadata does not hide accessible sections', async () => {
    const result = await load({ denyBranches: true });
    assert.equal(result.sections.length, 2);
    assert.equal(result.sectionsLoadError, '');
    assert.equal(result.schoolBranches[0].id, 'SGD');
    assert.match(result.status, /schoolBranches read rule/);
});
test('actual section permission denial remains a visible load error', async () => {
    const result = await load({ denySections: true });
    assert.equal(result.sections.length, 0);
    assert.match(result.sectionsLoadError, /Unable to load class sections: access was denied/);
});
test('successful branch metadata loads without a permission warning', async () => {
    const result = await load();
    assert.equal(result.sections.length, 2);
    assert.equal(result.schoolBranches[0].name, 'Sangareddy');
    assert.equal(result.status, '2 sections loaded.');
});
