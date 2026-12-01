export async function buildNav(entries, options) {
    const visible = entries
        .filter((entry) => !entry.nav?.hidden)
        .sort((a, b) => {
        const sortA = a.nav?.sort ?? a.registrationIndex;
        const sortB = b.nav?.sort ?? b.registrationIndex;
        return sortA - sortB || a.registrationIndex - b.registrationIndex;
    });
    const items = await Promise.all(visible.map(async (entry) => {
        const badge = entry.nav?.badge ? await entry.nav.badge() : null;
        return {
            label: entry.label,
            url: entry.url,
            ...(entry.nav?.group && { group: entry.nav.group }),
            ...(badge !== null && badge !== undefined && { badge }),
        };
    }));
    if (options.dashboardUrl) {
        items.unshift({ label: 'Dashboard', url: options.dashboardUrl, exact: true });
    }
    return { brand: options.brand, items };
}
