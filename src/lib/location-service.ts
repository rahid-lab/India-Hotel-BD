import districtData from "india-location-data/src/data/districts.json";
import stateData from "india-location-data/src/data/states.json";

export type State = {
  name: string;
  code: string;
};

export type District = {
  name: string;
  code: string;
  stateCode: string;
};

type PackageState = {
  id: string;
  name: string;
};

type PackageDistrict = {
  id: string;
  name: string;
  stateId: string;
};

export function getStates(): State[] {
  return (stateData as PackageState[])
    .map(({ id, name }) => ({ name, code: id }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getDistricts(stateCode: string): District[] {
  const normalizedCode = stateCode.trim();
  if (!normalizedCode) return [];

  return (districtData as PackageDistrict[])
    .filter((district) => district.stateId === normalizedCode)
    .map(({ id, name, stateId }) => ({
      name,
      code: id,
      stateCode: stateId,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function search(keyword: string): Array<State | District> {
  const normalizedKeyword = keyword.trim().toLocaleLowerCase();
  if (!normalizedKeyword) return [];

  return [
    ...getStates().filter((state) =>
      state.name.toLocaleLowerCase().includes(normalizedKeyword),
    ),
    ...(districtData as PackageDistrict[])
      .filter((district) =>
        district.name.toLocaleLowerCase().includes(normalizedKeyword),
      )
      .map(({ id, name, stateId }) => ({
        name,
        code: id,
        stateCode: stateId,
      })),
  ];
}