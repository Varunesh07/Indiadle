import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GuessInput } from '../../src/components/GuessInput.jsx';
import { GuessHistory } from '../../src/components/GuessHistory.jsx';
import { STATES_META, DISTRICTS_META } from '../../src/lib/mapData.js';

describe('GuessInput & GuessHistory components', () => {
  it('submits a valid state guess via keyboard Enter and prevents duplicates', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(() => ({ ok: true }));

    const { rerender } = render(
      <GuessInput
        mode="statele"
        items={STATES_META}
        guessedIds={new Set()}
        disabled={false}
        feedbackMessage={null}
        onSubmitGuess={onSubmit}
      />
    );

    const input = screen.getByRole('combobox');
    await user.type(input, 'Orissa{Enter}');
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].name).toBe('Odisha');

    rerender(
      <GuessInput
        mode="statele"
        items={STATES_META}
        guessedIds={new Set(['in-od'])}
        disabled={false}
        feedbackMessage={null}
        onSubmitGuess={onSubmit}
      />
    );

    await user.type(input, 'Odisha');
    expect(screen.getByText('Guessed')).toBeInTheDocument();
  });

  it('shows parent state subtitle in Districtle autocomplete for shared names', async () => {
    const user = userEvent.setup();
    render(
      <GuessInput
        mode="districtle"
        items={DISTRICTS_META}
        guessedIds={new Set()}
        disabled={false}
        feedbackMessage={null}
        onSubmitGuess={vi.fn()}
      />
    );

    await user.type(screen.getByRole('combobox'), 'Bilaspur');
    expect(screen.getByRole('option', { name: /Bilaspur.*Chhattisgarh/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Bilaspur.*Himachal Pradesh/ })).toBeInTheDocument();
  });

  it('fills input when clicking a suggestion without submitting until Guess is clicked', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(() => ({ ok: true }));
    render(
      <GuessInput
        mode="statele"
        items={STATES_META}
        guessedIds={new Set()}
        disabled={false}
        feedbackMessage={null}
        onSubmitGuess={onSubmit}
      />
    );

    const input = screen.getByRole('combobox');
    await user.type(input, 'M');
    const option = screen.getByRole('option', { name: /Maharashtra/ });
    await user.click(option);

    // Must NOT submit automatically on option tap/click
    expect(onSubmit).not.toHaveBeenCalled();
    expect(input).toHaveValue('Maharashtra');

    // Only submits when user clicks Guess
    await user.click(screen.getByRole('button', { name: 'Guess' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].name).toBe('Maharashtra');
  });

  it('renders chronological history with textual proximity labels and no distances', () => {
    const onInspect = vi.fn();
    render(
      <GuessHistory
        mode="statele"
        theme="light"
        guesses={[
          { id: 'in-kl', name: 'Kerala', type: 'state', regionId: 'in-kl', proximityId: 'cold' },
          { id: 'in-rj', name: 'Rajasthan', type: 'state', regionId: 'in-rj', proximityId: 'hot' },
        ]}
        onInspectGuess={onInspect}
      />
    );

    expect(screen.getByText('Kerala')).toBeInTheDocument();
    expect(screen.getByText('Cold')).toBeInTheDocument();
    expect(screen.getByText('Rajasthan')).toBeInTheDocument();
    expect(screen.getByText('Hot')).toBeInTheDocument();
    expect(screen.queryByText(/km/i)).not.toBeInTheDocument();
  });
});
