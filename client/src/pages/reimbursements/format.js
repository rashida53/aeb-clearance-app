export const formatAmount = (value) =>
    value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

export const formatDate = (value) =>
    new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', ...(value.length === 10 && { timeZone: 'UTC' }) });
