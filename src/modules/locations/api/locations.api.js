import api from '@core/api/axios';
import { endpoints } from '@core/api/endpoints';

const { cities, areas, sabilDictionary, sabilValidate, sabilAutoMatch } = endpoints.locations;

export const locationsApi = {
  listCities: (params) => api.get(cities, { params }),
  getCity: (id) => api.get(`${cities}/${id}`),
  createCity: (data) => api.post(cities, data),
  updateCity: (id, data) => api.patch(`${cities}/${id}`, data),
  reorderCities: (ids) => api.put(`${cities}/reorder`, { ids }),

  listAreas: (cityId) => api.get(`${cities}/${cityId}/areas`),
  createArea: (cityId, data) => api.post(`${cities}/${cityId}/areas`, data),
  bulkCreateAreas: (cityId, names, { sabilNames = false } = {}) =>
    api.post(`${cities}/${cityId}/areas/bulk`, { names, ...(sabilNames ? { sabil_names: true } : {}) }),
  reorderAreas: (cityId, ids) => api.put(`${cities}/${cityId}/areas/reorder`, { ids }),
  updateArea: (id, data) => api.patch(`${areas}/${id}`, data),

  sabilDictionary: (refresh = false) => api.get(sabilDictionary, { params: refresh ? { refresh: 1 } : {} }),
  sabilSuggestions: (cityId) => api.get(`${cities}/${cityId}/sabil-suggestions`),
  sabilValidate: (city, area) => api.post(sabilValidate, { city, area }),
  /** apply=false → preview only */
  sabilAutoMatch: ({ city_id = null, apply = false } = {}) =>
    api.post(sabilAutoMatch, { city_id, apply }),
};

/** Every query that shows cities/areas/prices somewhere — refreshed after any change here. */
export const LOCATION_QUERY_KEYS = [
  ['locations'],
  ['cities-admin'],
  ['store-cities'],
  ['cities'],
  ['areas'],
];
