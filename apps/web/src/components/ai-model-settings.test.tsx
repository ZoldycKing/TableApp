/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiSettingsView } from '@tableapp/schema'
import { AiModelSettings } from './ai-model-settings'

const actions = vi.hoisted(() => ({
  saveAiProviderAction: vi.fn(),
  setAiSourceAction: vi.fn(),
  deleteAiProviderAction: vi.fn(),
  testAiConnectionAction: vi.fn(),
}))

vi.mock('@/app/ai-actions', () => actions)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const baseSettings: AiSettingsView = {
  source: 'builtin',
  activeProviderId: null,
  builtin: { available: true, reason: null, modelName: 'GigaChat' },
  usage: {
    requestsUsed: 12,
    requestsLimit: 50,
    tokensUsed: 4_000,
    tokensLimit: 100_000,
    resetsAt: '2026-03-31T21:00:00.000Z',
    periodKey: '2026-03',
  },
  builtinLimitApplies: true,
  providers: [],
  secretsReady: true,
  secretsHint: null,
}

function openConnectForm() {
  fireEvent.click(screen.getByRole('button', { name: 'Подключить свою модель' }))
}

describe('AiModelSettings', () => {
  it('пустое состояние без открытой формы', () => {
    render(<AiModelSettings initial={baseSettings} />)
    expect(screen.getByRole('heading', { name: 'ИИ-модель' })).toBeTruthy()
    expect(screen.getByText('GigaChat')).toBeTruthy()
    expect(screen.getByText(/12\s*\/\s*50/)).toBeTruthy()
    expect(screen.getByText('Своя модель ещё не подключена')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Подключить свою модель' })).toBeTruthy()
    expect(screen.queryByText('Передача данных третьей стороне')).toBeNull()
    expect(screen.getByRole('button', { name: 'Проверить' })).toBeTruthy()
  })

  it('не показывает имена env в тестовом режиме', () => {
    render(<AiModelSettings initial={{
      ...baseSettings,
      builtin: { available: true, reason: 'Тестовый режим', modelName: 'GigaChat' },
    }} />)
    expect(screen.getByText('Тестовый режим')).toBeTruthy()
    expect(screen.queryByText(/GIGACHAT/)).toBeNull()
    expect(screen.queryByText(/mock/i)).toBeNull()
  })

  it('владельцу-не показывает отказ; denied — EmptyState', () => {
    render(<AiModelSettings initial={null} denied />)
    expect(screen.getByText('Раздел только для владельца')).toBeTruthy()
  })

  it('открывает форму и не даёт сохранить без чекбокса риска', () => {
    render(<AiModelSettings initial={baseSettings} />)
    openConnectForm()
    expect(screen.getByText('Передача данных третьей стороне')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Имя модели'), { target: { value: 'gpt-4o-mini' } })
    fireEvent.change(screen.getByLabelText('Базовый URL'), {
      target: { value: 'https://api.openai.com' },
    })
    fireEvent.change(screen.getByLabelText('Ключ API'), { target: { value: 'sk-test-123456' } })
    const submit = screen.getByRole('button', { name: 'Подключить и сделать основной' })
    expect(submit).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Проверить ключ' })).toBeTruthy()
    fireEvent.click(submit)
    expect(actions.saveAiProviderAction).not.toHaveBeenCalled()
  })

  it('после согласия сохраняет и показывает успех', async () => {
    actions.saveAiProviderAction.mockResolvedValue({
      ok: true,
      settings: {
        ...baseSettings,
        source: 'custom',
        activeProviderId: 'aip_1',
        builtinLimitApplies: false,
        providers: [{
          id: 'aip_1',
          kind: 'openai_compatible',
          label: 'OpenAI',
          model: 'gpt-4o-mini',
          baseUrl: 'https://api.openai.com',
          apiKeyMasked: '••••3456',
          riskAcceptedAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }],
      },
    })

    render(<AiModelSettings initial={baseSettings} />)
    openConnectForm()
    fireEvent.change(screen.getByLabelText('Имя модели'), { target: { value: 'gpt-4o-mini' } })
    fireEvent.change(screen.getByLabelText('Базовый URL'), {
      target: { value: 'https://api.openai.com' },
    })
    fireEvent.change(screen.getByLabelText('Ключ API'), { target: { value: 'sk-test-123456' } })
    fireEvent.click(screen.getByRole('checkbox', {
      name: /Понимаю риск/,
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Подключить и сделать основной' }))

    await waitFor(() => {
      expect(actions.saveAiProviderAction).toHaveBeenCalled()
    })
    expect(await screen.findByText('Активна')).toBeTruthy()
  })
})
