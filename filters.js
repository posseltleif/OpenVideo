'use strict';

/**
 * Minimal protobuf helpers to build YouTube InnerTube search filter params.
 * (search filters: sort by, upload date, type, duration, features)
 */

function varint(value) {
  const bytes = [];
  let v = value;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v) b |= 0x80;
    bytes.push(b);
  } while (v);
  return bytes;
}

function fieldVarint(num, value) {
  return [num << 3, ...varint(value)];
}

function fieldBytes(num, bytes) {
  return [num << 3 | 2, ...varint(bytes.length), ...bytes];
}

/**
 * Builds the base64url encoded params for the InnerTube search endpoint.
 * sortBy: 0 relevance, 1 rating, 2 upload date, 3 view count
 * uploadDate: 1 hour, 2 today, 3 week, 4 month, 5 year
 * type: 1 video, 2 channel, 3 playlist, 4 movie
 * duration: 1 short, 2 long, 3 medium
 */
function searchFilters({ sortBy, uploadDate, type, duration, features } = {}) {
  const filters = [];
  if (uploadDate) filters.push(...fieldVarint(1, uploadDate));
  if (type) filters.push(...fieldVarint(2, type));
  if (duration) filters.push(...fieldVarint(3, duration));
  if (features) filters.push(...fieldVarint(4, features));
  const out = [];
  if (sortBy) out.push(...fieldVarint(1, sortBy));
  if (filters.length) out.push(...fieldBytes(2, filters));
  return Buffer.from(out).toString('base64url');
}

const trendingParams = (extra = {}) =>
  searchFilters({ sortBy: 3, uploadDate: 3, type: 1, ...extra });

module.exports = { searchFilters, trendingParams, varint };
