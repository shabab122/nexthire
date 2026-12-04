import { useEffect, useState } from 'react';
import { Input, Select, Button, FormError } from './UI';
export const advancedDefaults = {
  salaryMin: '',
  salaryMax: '',
  skills: '',
  postedWithin: '',
  searchMode: 'keyword',
  salaryPeriod: 'month',
};
export function AdvancedCriteriaFields({ value, onChange }) {
  return (
    <>
      <Input
        label="Minimum salary"
        type="number"
        min={0}
        max={100000000}
        step={1}
        value={value.salaryMin ?? ''}
        onChange={(event) => onChange('salaryMin', event.target.value)}
      />
      <Input
        label="Maximum salary"
        type="number"
        min={value.salaryMin || 0}
        max={100000000}
        step={1}
        value={value.salaryMax ?? ''}
        onChange={(event) => onChange('salaryMax', event.target.value)}
      />
      <Select
        label="Salary period"
        value={value.salaryPeriod || 'month'}
        onChange={(event) => onChange('salaryPeriod', event.target.value)}
        options={[
          { value: 'month', label: 'Per month' },
          { value: 'year', label: 'Per year' },
        ]}
      />
      <Input
        label="Exact required skills"
        maxLength={220}
        placeholder="React, TypeScript"
        value={value.skills || ''}
        onChange={(event) => onChange('skills', event.target.value)}
        hint="Up to five comma-separated skills. Every skill must match."
      />
      <Select
        label="First published"
        value={value.postedWithin || ''}
        onChange={(event) => onChange('postedWithin', event.target.value)}
        options={[
          { value: '', label: 'Any posting date' },
          ...['1', '3', '7', '14', '30', '90'].map((value) => ({
            value,
            label: 'Within ' + value + ' day' + (value === '1' ? '' : 's'),
          })),
        ]}
      />
      <Select
        label="Keyword matching"
        value={value.searchMode || 'keyword'}
        onChange={(event) => onChange('searchMode', event.target.value)}
        options={[
          { value: 'keyword', label: 'Contains keywords' },
          { value: 'indexed', label: 'Indexed words' },
        ]}
        hint="Indexed search also looks in job descriptions and requirements."
      />
    </>
  );
}
export default function AdvancedSearch({ params, setParams }) {
  const read = () =>
    Object.fromEntries(
      Object.entries(advancedDefaults).map(([key, value]) => [key, params.get(key) ?? value]),
    );
  const [form, setForm] = useState(read),
    [error, setError] = useState('');
  useEffect(() => {
    setForm(read());
    setError('');
  }, [params]);
  return (
    <form
      className="advanced-search stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        if ((form.salaryMin !== '' || form.salaryMax !== '') && !params.get('currency')) {
          setError('Choose a salary currency above before filtering salary.');
          return;
        }
        const next = new URLSearchParams(params);
        for (const [key, value] of Object.entries(form)) {
          value !== '' ? next.set(key, value) : next.delete(key);
        }
        if (form.searchMode !== 'indexed' && next.get('sort') === 'relevance') next.delete('sort');
        next.delete('page');
        setParams(next);
      }}
    >
      <h3>Advanced filters</h3>
      <AdvancedCriteriaFields
        value={form}
        onChange={(key, value) => setForm({ ...form, [key]: value })}
      />
      <p className="field-hint">
        Salary ranges must overlap the selected amount range in the same currency and period.
      </p>
      <FormError message={error} />
      <Button type="submit" className="btn-primary btn-sm">
        Apply advanced filters
      </Button>
    </form>
  );
}
