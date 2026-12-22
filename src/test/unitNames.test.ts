import { describe, expect, it } from 'vitest'
import { compareUnitCodes } from '@/lib/unitNames'

describe('compareUnitCodes', () => {
  it('places Revise and Check 1-2 right after the lessons of units 1 and 2', () => {
    const codes = ['3B', 'R1-2', '2A', '3A', '1B', '2B', '1A']
    expect(codes.sort(compareUnitCodes)).toEqual(['1A', '1B', '2A', '2B', 'R1-2', '3A', '3B'])
  })

  it('keeps later revision units after the lessons they cover', () => {
    const codes = ['R3-4', '10A', '4B', 'R1-2', '5A', '2B']
    expect(codes.sort(compareUnitCodes)).toEqual(['2B', 'R1-2', '4B', 'R3-4', '5A', '10A'])
  })
})
