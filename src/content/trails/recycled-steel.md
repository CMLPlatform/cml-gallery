---
title: Recycled steel in electrical machinery
question: What happens to modelled greenhouse gas emissions when electrical machinery uses more recycled steel?
sources:
  - label: Modelled with
    name: RaMa-Scene modelling documentation
    url: https://rama-scene.readthedocs.io/en/latest/modelling.html#settings
  - label: Uses data from
    name: EXIOBASE v3.3.sm, V1 (Franco Donati and Arjan de Koning, 2019)
    url: https://doi.org/10.5281/zenodo.3533196
  - label: Reported in
    name: Donati et al. (2021), sections 3.1 and 4.3
    url: https://doi.org/10.1111/jiec.13046
---

## What changed in the model

The researchers increased secondary (recycled) steel input by **30%** and
reduced primary steel input by **8%** for electrical machinery production.
They compared the resulting greenhouse gas emissions with those in the
unchanged 2011 model, the baseline.

<table>
  <caption>Selected changes in modelled greenhouse gas emissions</caption>
  <thead>
    <tr>
      <th scope="col">Region</th>
      <th scope="col">Change from baseline</th>
    </tr>
  </thead>
  <tbody>
    <tr><th scope="row">Rest of Europe</th><td>−0.03%</td></tr>
    <tr><th scope="row">China</th><td>−0.02%</td></tr>
    <tr><th scope="row">United States</th><td>+0.01%</td></tr>
  </tbody>
</table>

Emissions fell slightly in two of these regions and rose slightly in the United
States. These are selected results from the published model, not a forecast or
a live rerun.

## How the researchers got the result

RaMa-Scene uses a version of EXIOBASE that tracks recycled materials separately.
To estimate how much primary steel to replace, the researchers assumed that
electrical machinery used the same mix of primary and recycled steel as the
world economy overall, and that both types of steel cost the same. Those
assumptions gave them the 8% reduction in primary steel input. They changed
the two inputs in the model and compared regional emissions with the baseline.

## Explore the results

In section 4.3 of the paper linked below, find the result for Rest of Asia
and Pacific. Compare its percentage change with the three in the table.
Which region had the largest decrease?
