"use client";

import React, { useMemo } from "react";
import { INDIA_LOCATIONS } from "@/lib/india-locations";

interface LocationSelectsProps {
  stateValue: string;
  districtValue: string;
  onStateChange: (state: string) => void;
  onDistrictChange: (district: string) => void;
  labelClassName?: string;
  selectClassName?: string;
}

export function LocationSelects({
  stateValue,
  districtValue,
  onStateChange,
  onDistrictChange,
  labelClassName = "text-xs font-bold uppercase text-stone-500 block mb-1.5",
  selectClassName = "w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm bg-white outline-none focus:border-forest",
}: LocationSelectsProps) {
  const districts = useMemo(
    () => INDIA_LOCATIONS[stateValue] || [],
    [stateValue]
  );

  return (
    <>
      <div>
        <label className={labelClassName}>State *</label>
        <select
          required
          value={stateValue}
          onChange={(e) => {
            onStateChange(e.target.value);
            onDistrictChange("");
          }}
          className={selectClassName}
        >
          <option value="">Select State</option>
          {Object.keys(INDIA_LOCATIONS).map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={labelClassName}>District *</label>
        <select
          required
          value={districtValue}
          onChange={(e) => onDistrictChange(e.target.value)}
          className={selectClassName}
        >
          <option value="">Select District</option>
          {districts.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
