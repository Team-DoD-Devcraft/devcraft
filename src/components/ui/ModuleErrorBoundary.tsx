import React, { Component, ErrorInfo, ReactNode } from 'react';
import { Panel } from './Panel';
import { Button } from './Button';

interface ModuleErrorBoundaryProps {
  moduleName: string;
  children: ReactNode;
}

interface ModuleErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ModuleErrorBoundary extends Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  public state: ModuleErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected runtime error',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[Module Error: ${this.props.moduleName}]`, error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  public render() {
    if (this.state.hasError) {
      return (
        <Panel className="mx-auto my-8 max-w-xl p-8 text-center">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-danger">
            Module Isolated Error · {this.props.moduleName}
          </p>
          <h2 className="mt-2 text-2xl font-bold text-ink">
            Something went wrong in {this.props.moduleName}
          </h2>
          <p className="mt-2 text-sm text-muted">{this.state.errorMessage}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Button onClick={this.handleReset}>Reload module</Button>
          </div>
        </Panel>
      );
    }

    return this.props.children;
  }
}
