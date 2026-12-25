import React from 'react'
import ErrorScreen from '@/app/ErrorScreen'
import { backupErrorReport } from '@/services/backup'
import type { AppErrorReport } from '@/shared/types'

interface State {
  hasError: boolean
}

export default class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, info)
    const report: AppErrorReport = {
      message: error.message,
      stack: error.stack ?? '',
      componentStack: info.componentStack ?? '',
      // Without the hash: in a join link it holds the token that opens the collection.
      url: window.location.origin + window.location.pathname,
      timestamp: new Date().toISOString(),
    }
    void backupErrorReport(report)
  }

  render() {
    if (this.state.hasError) {
      return <ErrorScreen />
    }
    return this.props.children
  }
}
