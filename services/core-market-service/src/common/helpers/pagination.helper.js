export const paginationValidate = (query) => {
    let { page, pageSize } = query;
    const pageDefault = 1;
    const pageSizeDefault = 10;
    const maxPageSize = 500;
    page = Number(page);
    pageSize = Number(pageSize);
    if (page <= 0) {
        page = pageDefault;
    }
    if (pageSize <= 0) {
        pageSize = pageSizeDefault;
    }
    if (!Number.isSafeInteger(page)) {
        page = pageDefault;
    }
    if (!Number.isSafeInteger(pageSize)) {
        pageSize = pageSizeDefault;
    }

    if (pageSize > maxPageSize) {
        pageSize = pageSizeDefault;
    }
    return { page, pageSize };
};
